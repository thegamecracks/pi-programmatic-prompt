import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = join(REPO_DIR, "src", "cli.ts");
const EXAMPLE_SNAPSHOT_PATH = join(REPO_DIR, "tests", "fixtures", "snapshot.json");
const EXTENSION_PATH = join(REPO_DIR, "src", "extension.ts");
const MODEL = "openai/gpt-6.2-sol";
const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

interface SnapshotFixture {
  basePrompt: string;
  agentDir: string;
  options: {
    selectedTools: string[];
    hiddenTools: string[];
    toolSnippets: Record<string, string>;
    toolGuidelines: Record<string, string[]>;
    promptGuidelines: string[];
    appendSystemPrompt: string;
    sections: Record<string, string>;
    cwd: string;
    contextFiles: Array<{ path: string; content: string }>;
    skills: never[];
  };
}

function makeFixture(specSource?: string): {
  snapshotPath: string;
  snapshot: SnapshotFixture;
} {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-cli-"));
  tempRoots.push(root);
  if (specSource !== undefined) {
    writeFileSync(join(root, "programmatic-prompt.ts"), specSource);
  }
  const snapshot: SnapshotFixture = {
    basePrompt: "BASE PROMPT",
    agentDir: root,
    options: {
      selectedTools: ["read"],
      hiddenTools: [],
      toolSnippets: { read: "Read a file." },
      toolGuidelines: { read: ["Use read."] },
      promptGuidelines: [],
      appendSystemPrompt: "",
      sections: {},
      cwd: "/tmp/project",
      contextFiles: [],
      skills: [],
    },
  };
  const snapshotPath = join(root, "snapshot.json");
  writeFileSync(snapshotPath, JSON.stringify(snapshot));
  return { snapshotPath, snapshot };
}

function extractCodeBlock(markdown: string): string {
  const match = markdown.match(/```[^\n]*\n([\s\S]*?)\n```/);
  assert.ok(match?.[1]);
  return match[1];
}

function runCli(args: string[], env: Record<string, string> = {}) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: "utf8",
    env: { ...process.env, PI_OFFLINE: "1", ...env },
  });
}

function makeLiveFixture(
  specSource?: string,
  extraExtensions: Record<string, string> = {},
): { agentDir: string; cwd: string; specPath: string } {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-live-"));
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
  const specPath = join(agentDir, "programmatic-prompt.ts");
  if (specSource !== undefined) writeFileSync(specPath, specSource);
  return { agentDir, cwd, specPath };
}

describe("preview CLI", () => {
  test("prints the authored prompt for a snapshot fixture", () => {
    const fixture = makeFixture(
      `export default (snapshot) => \`\${snapshot.basePrompt}|cwd=\${snapshot.options.cwd}\`;`,
    );

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "BASE PROMPT|cwd=/tmp/project\n");
  });

  test("previews the documented example fixture", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-example-"));
    tempRoots.push(root);
    const spec = extractCodeBlock(
      readFileSync(join(REPO_DIR, "docs", "examples", "programmatic-prompt.md"), "utf8"),
    )
      .replace(/import type \{ PromptSnapshot \} from "[^"]+";\n/, "")
      .replace("snapshot: PromptSnapshot", "snapshot");
    const snapshot = JSON.parse(readFileSync(EXAMPLE_SNAPSHOT_PATH, "utf8")) as {
      agentDir: string;
    };
    snapshot.agentDir = root;
    writeFileSync(join(root, "programmatic-prompt.ts"), `${spec}\n`);
    const snapshotPath = join(root, "snapshot.json");
    writeFileSync(snapshotPath, JSON.stringify(snapshot));

    const result = runCli(["preview", snapshotPath]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /You are a coding assistant/);
    assert.match(result.stdout, /<addendum>/);
    assert.match(result.stdout, /- review: Review a pull request\./);
    assert.doesNotMatch(result.stdout, /Pi documentation is long and verbose/);
  });

  test("prints the base prompt when the spec is missing", () => {
    const fixture = makeFixture();

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "BASE PROMPT\n");
  });

  test("prints the fallback prompt and reports spec errors with a nonzero exit", () => {
    const fixture = makeFixture(`export default () => { throw new Error("boom"); };`);

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 1);
    assert.equal(result.stdout, "BASE PROMPT\n");
    assert.match(result.stderr, /Error: .*boom/);
  });

  test("rejects malformed snapshots and invalid arguments", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-cli-bad-"));
    tempRoots.push(root);
    const badSnapshot = join(root, "snapshot.json");
    writeFileSync(badSnapshot, JSON.stringify({ basePrompt: "BASE" }));

    const malformed = runCli(["preview", badSnapshot]);
    assert.equal(malformed.status, 1);
    assert.equal(malformed.stdout, "");
    assert.match(malformed.stderr, /Invalid prompt snapshot/);

    const missingCommand = runCli([]);
    assert.equal(missingCommand.status, 1);
    assert.equal(missingCommand.stdout, "");
    assert.match(missingCommand.stderr, /Missing command/);
    assert.match(missingCommand.stderr, /Usage:/);

    const unknownOption = runCli(["preview", "--wat"]);
    assert.equal(unknownOption.status, 1);
    assert.match(unknownOption.stderr, /Unknown option: --wat/);
  });

  test("prints usage for help without a snapshot", () => {
    const result = runCli(["--help"]);

    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /Usage: programmatic-prompt <command>/);
  });
});

describe("check and capture CLI", () => {
  test("checks the extension layer from a live in-memory session", () => {
    const fixture = makeLiveFixture(
      `export default (snapshot) => "AUTHORED " + snapshot.options.cwd;`,
    );

    const result = runCli([
      "check",
      "extension",
      "--agent-dir",
      fixture.agentDir,
      "--cwd",
      fixture.cwd,
      "--model",
      MODEL,
    ]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `AUTHORED ${fixture.cwd}\n`);
    assert.equal(result.stderr, "");
  });

  test("checks both layers after provider request rewrites", () => {
    const fixture = makeLiveFixture(`export default () => "EXTENSION TOKEN";`, {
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

    const result = runCli(
      ["check", "--agent-dir", fixture.agentDir, "--cwd", fixture.cwd, "--model", MODEL],
      { PI_CODING_AGENT_DIR: fixture.agentDir },
    );

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /===== extension =====\nEXTENSION TOKEN\n/);
    assert.match(result.stdout, /===== provider =====\n/);
    assert.match(result.stdout, /EXTENSION TOKEN/);
    assert.match(result.stdout, /PROVIDER TOKEN/);
  });

  test("prints fallback layers and reports spec errors", () => {
    const fixture = makeLiveFixture(`export default () => { throw new Error("check boom"); };`);

    const result = runCli(
      [
        "check",
        "extension",
        "--agent-dir",
        fixture.agentDir,
        "--cwd",
        fixture.cwd,
        "--model",
        MODEL,
      ],
      { PI_CODING_AGENT_DIR: fixture.agentDir },
    );

    assert.equal(result.status, 1);
    assert.match(result.stdout, /You are a coding assistant/);
    assert.match(result.stderr, /programmatic-prompt failed: .*check boom/);
  });

  test("rejects bad check arguments", () => {
    const invalidLayer = runCli(["check", "system"]);
    assert.equal(invalidLayer.status, 1);
    assert.match(invalidLayer.stderr, /Invalid layer selection/);

    const extra = runCli(["check", "both", "extra"]);
    assert.equal(extra.status, 1);
    assert.match(extra.stderr, /Unexpected extra argument/);

    const previewFlags = runCli(["preview", "fixture.json", "--cwd", "/tmp"]);
    assert.equal(previewFlags.status, 1);
    assert.match(previewFlags.stderr, /preview does not accept live-session options/);
  });

  test("captures a validated snapshot and previews it", () => {
    const fixture = makeLiveFixture(
      `export default (snapshot) => "CAPTURED " + snapshot.options.cwd;`,
    );
    const snapshotPath = join(fixture.agentDir, "nested", "snapshot.json");

    const capture = runCli([
      "capture",
      snapshotPath,
      "--agent-dir",
      fixture.agentDir,
      "--cwd",
      fixture.cwd,
      "--model",
      MODEL,
    ]);

    assert.equal(capture.status, 0, capture.stderr);
    assert.equal(capture.stdout, "");
    const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as { agentDir: string };
    assert.equal(snapshot.agentDir, fixture.agentDir);

    const preview = runCli(["preview", snapshotPath]);
    assert.equal(preview.status, 0, preview.stderr);
    assert.equal(preview.stdout, `CAPTURED ${fixture.cwd}\n`);
  });

  test("captures even when the spec fails, so the fixture can reproduce it", () => {
    const fixture = makeLiveFixture(`export default () => { throw new Error("capture boom"); };`);
    const snapshotPath = join(fixture.agentDir, "snapshot.json");

    const capture = runCli([
      "capture",
      snapshotPath,
      "--agent-dir",
      fixture.agentDir,
      "--cwd",
      fixture.cwd,
      "--model",
      MODEL,
    ]);
    assert.equal(capture.status, 0, capture.stderr);

    const preview = runCli(["preview", snapshotPath]);
    assert.equal(preview.status, 1);
    assert.match(preview.stderr, /capture boom/);
  });

  test("reports missing capture output and unsupported live runs", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-no-ext-"));
    tempRoots.push(root);
    const agentDir = join(root, "agent");
    mkdirSync(agentDir, { recursive: true });

    const missingPath = runCli(["capture"]);
    assert.equal(missingPath.status, 1);
    assert.match(missingPath.stderr, /Missing snapshot path/);

    const noExtension = runCli(
      [
        "capture",
        join(root, "snapshot.json"),
        "--agent-dir",
        agentDir,
        "--cwd",
        root,
        "--model",
        MODEL,
        "--no-extensions",
      ],
      { PI_CODING_AGENT_DIR: agentDir },
    );
    assert.equal(noExtension.status, 1);
    assert.match(noExtension.stderr, /did not capture a snapshot/);
  });
});
