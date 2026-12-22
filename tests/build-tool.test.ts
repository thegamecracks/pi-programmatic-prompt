import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type {
  ExtensionAPI,
  ExtensionToolContext,
  ToolDefinition,
} from "@earendil-works/pi-coding-agent";

import { createBuildToolActivator, SHOW_PROMPT_TOOL_NAME } from "../src/build-tool.ts";
import { createPromptSnapshot, type PromptSnapshot } from "../src/prompt-snapshot.ts";

const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

function makeTempDir(): string {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-tool-"));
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

function registerTool() {
  const definitions: ToolDefinition[] = [];
  const pi = {
    registerTool(definition: ToolDefinition) {
      definitions.push(definition);
    },
  } as unknown as ExtensionAPI;
  return { pi, definitions };
}

function toolText(result: Awaited<ReturnType<ToolDefinition["execute"]>>): string {
  const content = result.content[0];
  assert.ok(content);
  if (content.type !== "text") throw new Error("expected text content");
  return content.text;
}

describe("show_programmatic_prompt registration", () => {
  test("registers once with read-only annotations and sequential execution", () => {
    const { pi, definitions } = registerTool();
    const activate = createBuildToolActivator(
      pi,
      {
        getLatestSnapshot: () => undefined,
        getActivePrompt: () => ({ resolved: false }),
      },
      "/tmp/agent",
    );

    activate();
    activate();

    assert.equal(definitions.length, 1);
    const definition = definitions[0];
    assert.ok(definition);
    assert.equal(definition.name, SHOW_PROMPT_TOOL_NAME);
    assert.match(definition.description, /Preview the latest programmatic prompt spec/);
    assert.deepEqual(definition.annotations, {
      readOnlyHint: true,
      idempotentHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });
    assert.equal(definition.executionMode, "sequential");
    assert.equal(definition.defaultActive, undefined);
  });

  test("reports an actionable error before any snapshot is captured", async () => {
    const dir = makeTempDir();
    const { pi, definitions } = registerTool();
    createBuildToolActivator(
      pi,
      {
        getLatestSnapshot: () => undefined,
        getActivePrompt: () => ({ resolved: false }),
      },
      dir,
    )();
    const definition = definitions[0];
    assert.ok(definition);

    const result = await definition.execute(
      "tool-call",
      {},
      undefined,
      undefined,
      {} as ExtensionToolContext,
    );

    assert.equal(result.isError, true);
    assert.deepEqual(result.details, {});
    assert.match(toolText(result), new RegExp(`Spec: ${join(dir, "programmatic-prompt.ts")}`));
    assert.match(toolText(result), /no prompt snapshot has been captured yet/);
  });

  test("returns authored previews with matching, differing, and unresolved sessions", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot(dir);
    writeFileSync(join(dir, "programmatic-prompt.ts"), `export default () => "AUTHORED";`);

    for (const [active, expected] of [
      [{ resolved: true, prompt: "AUTHORED" }, "matches the active session prompt"],
      [{ resolved: true, prompt: "OTHER" }, "differs from the active session prompt"],
      [{ resolved: false }, "not resolved yet"],
    ] as const) {
      const { pi, definitions } = registerTool();
      const hooks = { getLatestSnapshot: () => snapshot, getActivePrompt: () => active };
      createBuildToolActivator(pi, hooks, dir)();
      const result = await definitions[0]!.execute(
        "tool-call",
        {},
        undefined,
        undefined,
        {} as ExtensionToolContext,
      );

      assert.equal(result.isError, undefined);
      assert.deepEqual(result.details, {});
      const text = toolText(result);
      assert.ok(text.includes(`Spec: ${join(dir, "programmatic-prompt.ts")}`));
      assert.ok(text.includes("Status: authored prompt"));
      assert.ok(text.includes(`Session: ${expected}`));
      assert.ok(text.endsWith("Prompt:\nAUTHORED"));
    }
  });

  test("returns base prompt previews for missing specs and pass-through", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot(dir);

    for (const [source, expectedStatus] of [
      [undefined, "no override (missing spec)"],
      [`export default () => null;`, "no override (pass-through)"],
    ] as const) {
      if (source === undefined) {
        rmSync(join(dir, "programmatic-prompt.ts"), { force: true });
      } else {
        writeFileSync(join(dir, "programmatic-prompt.ts"), source);
      }
      const { pi, definitions } = registerTool();
      createBuildToolActivator(
        pi,
        { getLatestSnapshot: () => snapshot, getActivePrompt: () => ({ resolved: false }) },
        dir,
      )();
      const result = await definitions[0]!.execute(
        "tool-call",
        {},
        undefined,
        undefined,
        {} as ExtensionToolContext,
      );

      assert.equal(result.isError, undefined);
      const text = toolText(result);
      assert.ok(text.includes(`Status: ${expectedStatus}`));
      assert.ok(text.endsWith("Prompt:\nBASE PROMPT"));
    }
  });

  test("returns spec resolution errors as tool errors", async () => {
    const dir = makeTempDir();
    const snapshot = makeSnapshot(dir);
    writeFileSync(
      join(dir, "programmatic-prompt.ts"),
      `export default () => { throw new Error("tool boom"); };`,
    );
    const { pi, definitions } = registerTool();
    createBuildToolActivator(
      pi,
      { getLatestSnapshot: () => snapshot, getActivePrompt: () => ({ resolved: false }) },
      dir,
    )();

    const result = await definitions[0]!.execute(
      "tool-call",
      {},
      undefined,
      undefined,
      {} as ExtensionToolContext,
    );

    assert.equal(result.isError, true);
    assert.deepEqual(result.details, {});
    assert.match(toolText(result), /Spec: .*programmatic-prompt\.ts/);
    assert.match(toolText(result), /Resolution error: .*tool boom/);
  });
});
