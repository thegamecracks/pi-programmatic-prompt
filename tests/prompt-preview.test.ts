import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { previewPrompt } from "../src/prompt-preview.ts";
import { createPromptSnapshot, type PromptSnapshot } from "../src/prompt-snapshot.ts";

const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

function makeTempDir(): string {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-preview-"));
  tempRoots.push(root);
  return root;
}

function makeSnapshot(agentDir: string): PromptSnapshot {
  return createPromptSnapshot({
    basePrompt: "BASE PROMPT",
    agentDir,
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
  });
}

describe("previewPrompt", () => {
  test("reports an authored prompt and matches the active session prompt", async () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "programmatic-prompt.ts"), `export default () => "AUTHORED";`);

    const preview = await previewPrompt({
      snapshot: makeSnapshot(dir),
      active: { resolved: true, prompt: "AUTHORED" },
    });

    assert.equal(preview.specPath, join(dir, "programmatic-prompt.ts"));
    assert.equal(preview.prompt, "AUTHORED");
    assert.deepEqual(preview.status, { kind: "authored", prompt: "AUTHORED" });
    assert.deepEqual(preview.session, { kind: "matches" });
  });

  test("distinguishes missing specs from pass-through and unresolved sessions", async () => {
    const dir = makeTempDir();

    const missing = await previewPrompt({
      snapshot: makeSnapshot(dir),
      active: { resolved: false },
    });
    assert.equal(missing.prompt, "BASE PROMPT");
    assert.deepEqual(missing.status, {
      kind: "no-override",
      reason: "missing-spec",
      prompt: "BASE PROMPT",
    });
    assert.deepEqual(missing.session, { kind: "unresolved" });

    writeFileSync(join(dir, "programmatic-prompt.ts"), `export default () => undefined;`);
    const passThrough = await previewPrompt({
      snapshot: makeSnapshot(dir),
      active: { resolved: true, prompt: "OTHER" },
    });
    assert.equal(passThrough.prompt, "BASE PROMPT");
    assert.deepEqual(passThrough.status, {
      kind: "no-override",
      reason: "pass-through",
      prompt: "BASE PROMPT",
    });
    assert.deepEqual(passThrough.session, { kind: "differs" });
  });

  test("reports resolution errors and treats a resolved state without a prompt as unresolved", async () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, "programmatic-prompt.ts"),
      `export default () => { throw new Error("preview boom"); };`,
    );

    const preview = await previewPrompt({
      snapshot: makeSnapshot(dir),
      active: { resolved: true },
    });

    assert.equal(preview.prompt, "BASE PROMPT");
    assert.equal(preview.status.kind, "error");
    if (preview.status.kind !== "error") throw new Error("expected an error status");
    assert.match(preview.status.error.message, /preview boom/);
    assert.deepEqual(preview.session, { kind: "unresolved" });
  });
});
