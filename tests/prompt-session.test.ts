import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createJiti } from "jiti";

import {
  createPromptSession,
  createPromptSnapshot,
  type PromptSnapshot,
  resolvePromptSpec,
} from "../src/index.ts";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

function makeSnapshot(overrides: Partial<PromptSnapshot> = {}): PromptSnapshot {
  return createPromptSnapshot({
    basePrompt: "BASE PROMPT",
    agentDir: "/tmp/agent",
    options: {
      selectedTools: ["read"],
      hiddenTools: [],
      toolSnippets: { read: "Read a file." },
      toolGuidelines: { read: ["Use read."] },
      promptGuidelines: ["Be concise."],
      appendSystemPrompt: "",
      sections: {},
      cwd: "/tmp/project",
      contextFiles: [],
      skills: [],
    },
    ...overrides,
  });
}

function makeTempDir(): string {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-"));
  tempRoots.push(root);
  return root;
}

function writeSpec(dir: string, body: string): string {
  const specPath = join(dir, "programmatic-prompt.ts");
  writeFileSync(specPath, body);
  return specPath;
}

describe("createPromptSession", () => {
  test("passes through the base prompt when the spec is missing", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, {});
  });

  test("returns the authored string, including an empty string", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    writeSpec(dir, `export default () => "AUTHORED";`);

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, { prompt: "AUTHORED" });

    const emptySession = createPromptSession();
    writeSpec(dir, `export default () => "";`);
    const emptyResolution = await emptySession.resolveSessionPrompt(
      makeSnapshot({ agentDir: dir }),
    );
    assert.deepEqual(emptyResolution, { prompt: "" });
  });

  test("awaits an async spec before using its string result", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    writeSpec(dir, `export default async () => "ASYNC AUTHORED";`);

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, { prompt: "ASYNC AUTHORED" });
  });

  test("reports a rejected promise as a spec error", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    const specPath = writeSpec(
      dir,
      `export default async () => { throw new Error("async boom"); };`,
    );

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.equal(resolution.prompt, "BASE PROMPT");
    assert.equal(resolution.error?.message, `Prompt spec at ${specPath} failed: async boom`);
  });

  test("imports relative helper modules and node built-ins", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    writeFileSync(join(dir, "prompt-helper.ts"), `export const marker = "HELPER";\n`);
    writeSpec(
      dir,
      `import { join } from "node:path";
import { marker } from "./prompt-helper.ts";
export default () => marker + ":" + join("a", "b");`,
    );

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, { prompt: "HELPER:a/b" });
  });

  test("treats undefined and null returns as pass-through", async () => {
    const dir = makeTempDir();

    const undefinedSession = createPromptSession();
    writeSpec(dir, `export default async () => undefined;`);
    assert.deepEqual(
      await undefinedSession.resolveSessionPrompt(makeSnapshot({ agentDir: dir })),
      {},
    );

    const nullSession = createPromptSession();
    writeSpec(dir, `export default () => null;`);
    assert.deepEqual(await nullSession.resolveSessionPrompt(makeSnapshot({ agentDir: dir })), {});
  });

  test("falls back to the base prompt on invalid exports, returns, and throws", async () => {
    const dir = makeTempDir();
    const specPath = join(dir, "programmatic-prompt.ts");
    const snapshot = makeSnapshot({ agentDir: dir });

    const noDefault = createPromptSession();
    writeSpec(dir, `export const value = "x";`);
    const noDefaultResolution = await noDefault.resolveSessionPrompt(snapshot);
    assert.equal(noDefaultResolution.prompt, "BASE PROMPT");
    assert.match(noDefaultResolution.error?.message ?? "", /default-export a function/);

    const nonString = createPromptSession();
    writeSpec(dir, `export default () => 42;`);
    const nonStringResolution = await nonString.resolveSessionPrompt(snapshot);
    assert.equal(nonStringResolution.prompt, "BASE PROMPT");
    assert.match(nonStringResolution.error?.message ?? "", /received number/);

    const throwing = createPromptSession();
    writeSpec(dir, `export default () => { throw new Error("boom"); };`);
    const throwingResolution = await throwing.resolveSessionPrompt(snapshot);
    assert.equal(throwingResolution.prompt, "BASE PROMPT");
    assert.equal(throwingResolution.error?.message, `Prompt spec at ${specPath} failed: boom`);
  });

  test("delivers a spec error only on the first resolve", async () => {
    const dir = makeTempDir();
    writeSpec(dir, `export default () => { throw new Error("boom"); };`);
    const session = createPromptSession();
    const snapshot = makeSnapshot({ agentDir: dir });

    const first = await session.resolveSessionPrompt(snapshot);
    assert.equal(first.prompt, "BASE PROMPT");
    assert.match(first.error?.message ?? "", /boom/);

    const second = await session.resolveSessionPrompt(snapshot);
    assert.equal(second.prompt, "BASE PROMPT");
    assert.equal(second.error, undefined);
  });

  test("passes a frozen snapshot to the spec", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    writeSpec(
      dir,
      `export default (snapshot) => [
        Object.isFrozen(snapshot),
        Object.isFrozen(snapshot.options),
        Object.isFrozen(snapshot.options.selectedTools),
      ].join(",");`,
    );

    const resolution = await session.resolveSessionPrompt(makeSnapshot({ agentDir: dir }));

    assert.equal(resolution.prompt, "true,true,true");
  });

  test("fixes the session prompt from the first snapshot and re-evaluates in a fresh session", async () => {
    const dir = makeTempDir();
    const specPath = writeSpec(dir, `export default (snapshot) => "FIRST:" + snapshot.basePrompt;`);
    const session = createPromptSession();

    const first = await session.resolveSessionPrompt(
      makeSnapshot({ agentDir: dir, basePrompt: "A" }),
    );
    const cached = await session.resolveSessionPrompt(
      makeSnapshot({ agentDir: dir, basePrompt: "B" }),
    );
    assert.equal(first.prompt, "FIRST:A");
    assert.equal(cached.prompt, "FIRST:A");

    writeFileSync(specPath, `export default () => "SECOND";`);
    const freshSession = createPromptSession();
    const fresh = await freshSession.resolveSessionPrompt(
      makeSnapshot({ agentDir: dir, basePrompt: "C" }),
    );
    assert.equal(fresh.prompt, "SECOND");
  });
});

describe("resolvePromptSpec", () => {
  test("returns no override when the spec is missing", async () => {
    const dir = makeTempDir();

    const resolution = await resolvePromptSpec(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, {});
  });

  test("re-evaluates the latest spec on every call", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot({ agentDir: dir });
    writeSpec(dir, `export default () => "ONE";`);

    assert.deepEqual(await resolvePromptSpec(snapshot), { prompt: "ONE" });

    writeSpec(dir, `export default () => "TWO";`);
    assert.deepEqual(await resolvePromptSpec(snapshot), { prompt: "TWO" });
  });

  test("re-evaluates an edited spec when loaded through a jiti-transformed module", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot({ agentDir: dir });
    writeSpec(dir, `export default () => "ONE";`);

    const jiti = createJiti(import.meta.url, { moduleCache: false, tryNative: false });
    const loaded = await jiti.import<typeof import("../src/prompt-session.ts")>(
      pathToFileURL(join(REPO_DIR, "src", "prompt-session.ts")).href,
    );

    assert.deepEqual(await loaded.resolvePromptSpec(snapshot), { prompt: "ONE" });

    writeSpec(dir, `export default () => "TWO";`);
    assert.deepEqual(await loaded.resolvePromptSpec(snapshot), { prompt: "TWO" });
  });

  test("returns pass-through and fallback errors without session state", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot({ agentDir: dir });

    writeSpec(dir, `export default () => undefined;`);
    assert.deepEqual(await resolvePromptSpec(snapshot), {});

    const specPath = writeSpec(dir, `export default () => { throw new Error("boom"); };`);
    const failed = await resolvePromptSpec(snapshot);
    assert.equal(failed.prompt, "BASE PROMPT");
    assert.equal(failed.error?.message, `Prompt spec at ${specPath} failed: boom`);
  });
});
