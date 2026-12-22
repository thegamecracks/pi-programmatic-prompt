import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CAPTURE_PATH_ENV } from "../src/capture.ts";
import {
  captureLiveSnapshot,
  extractSystemPromptFromPayload,
  formatSystemPrompts,
  readLivePrompts,
} from "../src/live-session.ts";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSION_PATH = join(REPO_DIR, "src", "extension.ts");
const MODEL = "openai/gpt-6.2-sol";
const tempRoots: string[] = [];
const originalAgentDir = process.env["PI_CODING_AGENT_DIR"];
const originalCapturePath = process.env[CAPTURE_PATH_ENV];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
  if (originalAgentDir === undefined) delete process.env["PI_CODING_AGENT_DIR"];
  else process.env["PI_CODING_AGENT_DIR"] = originalAgentDir;
  if (originalCapturePath === undefined) delete process.env[CAPTURE_PATH_ENV];
  else process.env[CAPTURE_PATH_ENV] = originalCapturePath;
});

function makeFixture(
  specSource?: string,
  extraExtensions: Record<string, string> = {},
  settings?: Record<string, unknown>,
): { agentDir: string; cwd: string; specPath: string } {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-live-test-"));
  tempRoots.push(root);
  const agentDir = join(root, "agent");
  const cwd = join(root, "project");
  mkdirSync(join(agentDir, "extensions"), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(
    join(agentDir, "extensions", "load-programmatic-prompt.ts"),
    `export { default } from ${JSON.stringify(new URL(`file://${EXTENSION_PATH}`).href)};\n`,
  );
  for (const [name, source] of Object.entries(extraExtensions)) {
    writeFileSync(join(agentDir, "extensions", name), source);
  }
  if (settings !== undefined)
    writeFileSync(join(agentDir, "settings.json"), JSON.stringify(settings));
  const specPath = join(agentDir, "programmatic-prompt.ts");
  if (specSource !== undefined) writeFileSync(specPath, specSource);
  return { agentDir, cwd, specPath };
}

function baseOptions(fixture: { agentDir: string; cwd: string }) {
  return {
    agentDir: fixture.agentDir,
    cwd: fixture.cwd,
    model: MODEL,
    noSkills: true,
    noContextFiles: true,
  } as const;
}

describe("extractSystemPromptFromPayload", () => {
  test("extracts every supported payload shape", () => {
    assert.equal(
      extractSystemPromptFromPayload({
        system: ["TOP", "", [{ text: "ARRAY TEXT" }]],
        systemInstruction: "INSTRUCTION",
        instructions: { content: [{ text: "NESTED" }] },
        config: {
          system: "CONFIG",
          system_instruction: { parts: ["PART"] },
        },
        messages: [
          null,
          42,
          { role: "user", content: "IGNORED" },
          { role: "system", content: "SYSTEM" },
          { role: "developer", text: "DEVELOPER" },
        ],
        input: [{ role: "system", content: [{ text: "INPUT" }] }],
        contents: [{ role: "developer", parts: [{ content: "CONTENTS" }] }],
      }),
      [
        "TOP\nARRAY TEXT",
        "INSTRUCTION",
        "NESTED",
        "CONFIG",
        "PART",
        "SYSTEM",
        "DEVELOPER",
        "INPUT",
        "CONTENTS",
      ].join("\n\n"),
    );
  });

  test("ignores record values without text", () => {
    assert.throws(
      () => extractSystemPromptFromPayload({ system: { value: "IGNORED" }, messages: [] }),
      /Could not find a system prompt/,
    );
  });

  test("rejects non-objects and payloads without system text", () => {
    assert.throws(() => extractSystemPromptFromPayload("not a payload"), /not an object/);
    assert.throws(
      () => extractSystemPromptFromPayload({ messages: [{ role: "user", content: "USER" }] }),
      /Could not find a system prompt/,
    );
  });
});

describe("formatSystemPrompts", () => {
  test("formats each selected layer and rejects missing layers", () => {
    assert.equal(formatSystemPrompts("extension", { extension: "EXT", diagnostics: [] }), "EXT\n");
    assert.equal(
      formatSystemPrompts("provider", { provider: "PROV\n", diagnostics: [] }),
      "PROV\n",
    );
    assert.equal(
      formatSystemPrompts("both", { extension: "EXT", provider: "PROV", diagnostics: [] }),
      "===== extension =====\nEXT\n===== provider =====\nPROV\n",
    );

    assert.throws(() => formatSystemPrompts("extension", { diagnostics: [] }), /Extension/);
    assert.throws(() => formatSystemPrompts("provider", { diagnostics: [] }), /Provider/);
    assert.throws(() => formatSystemPrompts("both", { diagnostics: [] }), /Extension/);
    assert.throws(
      () => formatSystemPrompts("both", { extension: "EXT", diagnostics: [] }),
      /Provider/,
    );
  });
});

describe("readLivePrompts", () => {
  test("captures the extension layer and restores an unset agent directory", async () => {
    const fixture = makeFixture(`export default () => "EXTENSION LAYER";`);
    delete process.env["PI_CODING_AGENT_DIR"];

    const result = await readLivePrompts({ ...baseOptions(fixture), selection: "extension" });

    assert.equal(result.extension, "EXTENSION LAYER");
    assert.deepEqual(result.diagnostics, []);
    assert.equal(process.env["PI_CODING_AGENT_DIR"], undefined);
  });

  test("uses the agent directory from the environment and restores it", async () => {
    const fixture = makeFixture(`export default () => "ENV AGENT DIR";`);
    process.env["PI_CODING_AGENT_DIR"] = fixture.agentDir;

    const result = await readLivePrompts({
      selection: "extension",
      cwd: fixture.cwd,
      model: MODEL,
      noSkills: true,
      noContextFiles: true,
    });

    assert.equal(result.extension, "ENV AGENT DIR");
    assert.equal(process.env["PI_CODING_AGENT_DIR"], fixture.agentDir);
  });

  test("captures the provider layer after request rewrites", async () => {
    const fixture = makeFixture(`export default () => "EXTENSION TOKEN";`, {
      "probe.ts": `
export default function (pi) {
  pi.on("before_provider_request", (event) => {
    const payload = event.payload;
    if (Array.isArray(payload.messages)) {
      return { ...payload, messages: [...payload.messages, { role: "system", content: "PROVIDER TOKEN" }] };
    }
    if (Array.isArray(payload.input)) {
      return { ...payload, input: [...payload.input, { role: "system", content: "PROVIDER TOKEN" }] };
    }
    return undefined;
  });
}
`,
    });

    const result = await readLivePrompts({ ...baseOptions(fixture), selection: "provider" });

    assert.match(result.provider ?? "", /EXTENSION TOKEN/);
    assert.match(result.provider ?? "", /PROVIDER TOKEN/);
  });

  test("captures both layers and reports spec diagnostics", async () => {
    const fixture = makeFixture(`export default () => { throw new Error("live boom"); };`, {
      "probe.ts": `
export default function (pi) {
  pi.on("before_provider_request", (event) => {
    const payload = event.payload;
    if (Array.isArray(payload.messages)) {
      return { ...payload, messages: [...payload.messages, { role: "system", content: "PROVIDER TOKEN" }] };
    }
    if (Array.isArray(payload.input)) {
      return { ...payload, input: [...payload.input, { role: "system", content: "PROVIDER TOKEN" }] };
    }
    return undefined;
  });
}
`,
    });

    const result = await readLivePrompts({ ...baseOptions(fixture), selection: "both" });

    assert.match(result.extension ?? "", /You are a coding assistant/);
    assert.match(result.provider ?? "", /PROVIDER TOKEN/);
    assert.equal(result.diagnostics.length, 1);
    assert.match(result.diagnostics[0] ?? "", /live boom/);
    assert.equal(process.env[CAPTURE_PATH_ENV], undefined);
  });

  test("selects the exact default model from settings", async () => {
    const fixture = makeFixture(
      `export default () => "DEFAULT MODEL";`,
      {},
      { defaultProvider: "openai", defaultModel: "gpt-6.2-sol" },
    );

    const result = await readLivePrompts({
      selection: "extension",
      agentDir: fixture.agentDir,
      cwd: fixture.cwd,
      noSkills: true,
      noContextFiles: true,
    });

    assert.equal(result.extension, "DEFAULT MODEL");
  });

  test("falls back to the first catalog model without configured defaults", async () => {
    const fixture = makeFixture(`export default () => "FALLBACK MODEL";`);

    const result = await readLivePrompts({
      selection: "extension",
      agentDir: fixture.agentDir,
      cwd: fixture.cwd,
      noSkills: true,
      noContextFiles: true,
    });

    assert.equal(result.extension, "FALLBACK MODEL");
  });

  test("resolves a fuzzy configured default model", async () => {
    const fixture = makeFixture(
      `export default () => "FUZZY DEFAULT";`,
      {},
      { defaultProvider: "openai", defaultModel: "gpt-6.2" },
    );

    const result = await readLivePrompts({
      selection: "extension",
      agentDir: fixture.agentDir,
      cwd: fixture.cwd,
      noSkills: true,
      noContextFiles: true,
    });

    assert.equal(result.extension, "FUZZY DEFAULT");
  });

  test("rejects an invalid model override", async () => {
    const fixture = makeFixture(`export default () => "UNUSED";`);

    await assert.rejects(
      readLivePrompts({
        ...baseOptions(fixture),
        selection: "extension",
        model: "not/a-model",
      }),
      /Model/,
    );
  });
});

describe("captureLiveSnapshot", () => {
  test("captures a validated snapshot and restores an existing capture path", async () => {
    const fixture = makeFixture(`export default (snapshot) => "CAPTURED " + snapshot.options.cwd;`);
    process.env[CAPTURE_PATH_ENV] = "/tmp/previous-capture.json";

    const snapshot = await captureLiveSnapshot(baseOptions(fixture));

    assert.equal(snapshot.agentDir, fixture.agentDir);
    assert.equal(snapshot.options.cwd, fixture.cwd);
    assert.equal(process.env[CAPTURE_PATH_ENV], "/tmp/previous-capture.json");
  });

  test("reports when no extension captures a snapshot", async () => {
    const fixture = makeFixture(`export default () => "UNUSED";`);

    await assert.rejects(
      captureLiveSnapshot({ ...baseOptions(fixture), noExtensions: true }),
      /did not capture a snapshot/,
    );
  });
});
