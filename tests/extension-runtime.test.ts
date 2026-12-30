import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ContextWithSystemEvent, ExtensionContext } from "@earendil-works/pi-coding-agent";

import { createPromptRuntime } from "../src/extension-runtime.ts";

const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

function makeAgentDir(): string {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-runtime-"));
  tempRoots.push(root);
  return root;
}

function promptOptions() {
  return {
    selectedTools: ["read", "bash"],
    hiddenTools: [],
    toolSnippets: {},
    toolGuidelines: {},
    promptGuidelines: [],
    appendSystemPrompt: "",
    sections: {},
    cwd: "/tmp/project",
    contextFiles: [],
    skills: [],
  };
}

function makeContext(): Pick<ExtensionContext, "ui"> {
  return {
    ui: {
      notify() {},
    } as unknown as ExtensionContext["ui"],
  };
}

function makeEvent() {
  return {
    systemPrompt: "BASE PROMPT",
    systemPromptOptions: promptOptions(),
  };
}

type Transcript = ContextWithSystemEvent["messages"];

describe("PromptRuntime context_with_system synchronization", () => {
  test("rewrites the shared transcript in place to the authored prompt and merged tools", async () => {
    const agentDir = makeAgentDir();
    writeFileSync(
      join(agentDir, "programmatic-prompt.ts"),
      `export default () => "AUTHORED PROMPT";`,
    );
    const runtime = createPromptRuntime(agentDir);

    assert.deepEqual(await runtime.beforeAgentStart(makeEvent(), makeContext()), {
      systemPrompt: "AUTHORED PROMPT",
    });

    const readTool = { name: "read", description: "Read", parameters: {} };
    const bashTool = { name: "bash", description: "Bash", parameters: {} };
    const transcript = [
      {
        role: "system",
        content: "",
        sections: { rules: "- rule" },
        toolsAdded: [readTool],
        timestamp: 1,
      },
      { role: "user", content: "hello", timestamp: 2 },
      {
        role: "system",
        content: "",
        sections: { docs: "docs" },
        toolsAdded: [bashTool],
        toolsRemoved: [{ name: "read" }],
        timestamp: 3,
      },
    ] as unknown as Transcript;
    const shallowCopy = [...transcript];

    runtime.contextWithSystem({ messages: transcript });

    assert.equal(shallowCopy[0], transcript[0]);
    assert.deepEqual(transcript[0], {
      role: "system",
      content: "AUTHORED PROMPT",
      toolsAdded: [bashTool],
      timestamp: 1,
    });
    assert.equal(transcript[1]?.role, "user");
    assert.deepEqual(transcript[2], {
      role: "system",
      content: "",
      timestamp: 3,
    });
    assert.equal(transcript.length, 3);

    // Repeated resolutions keep the same override and take the cached branch.
    assert.deepEqual(await runtime.beforeAgentStart(makeEvent(), makeContext()), {
      systemPrompt: "AUTHORED PROMPT",
    });
  });

  test("removes toolsAdded when the replayed tool loadout is empty", async () => {
    const agentDir = makeAgentDir();
    writeFileSync(join(agentDir, "programmatic-prompt.ts"), `export default () => "NO TOOLS";`);
    const runtime = createPromptRuntime(agentDir);
    await runtime.beforeAgentStart(makeEvent(), makeContext());

    const transcript = [
      {
        role: "system",
        content: "",
        toolsAdded: [{ name: "read", description: "Read", parameters: {} }],
        timestamp: 1,
      },
      {
        role: "system",
        content: "",
        toolsRemoved: [{ name: "read" }],
        timestamp: 2,
      },
    ] as unknown as Transcript;

    runtime.contextWithSystem({ messages: transcript });

    assert.equal("toolsAdded" in (transcript[0] ?? {}), false);
    assert.equal("toolsRemoved" in (transcript[0] ?? {}), false);
  });

  test("leaves transcripts untouched when the spec passes through or the head is not a system message", async () => {
    const passThroughDir = makeAgentDir();
    const passThroughRuntime = createPromptRuntime(passThroughDir);
    assert.equal(await passThroughRuntime.beforeAgentStart(makeEvent(), makeContext()), undefined);

    const userOnly = [{ role: "user", content: "hello", timestamp: 1 }] as unknown as Transcript;
    passThroughRuntime.contextWithSystem({ messages: userOnly });
    assert.deepEqual(userOnly, [{ role: "user", content: "hello", timestamp: 1 }]);

    const authoredDir = makeAgentDir();
    writeFileSync(join(authoredDir, "programmatic-prompt.ts"), `export default () => "AUTHORED";`);
    const authoredRuntime = createPromptRuntime(authoredDir);
    await authoredRuntime.beforeAgentStart(makeEvent(), makeContext());

    const empty: Transcript = [];
    authoredRuntime.contextWithSystem({ messages: empty });
    assert.deepEqual(empty, []);

    authoredRuntime.contextWithSystem({ messages: userOnly });
    assert.deepEqual(userOnly, [{ role: "user", content: "hello", timestamp: 1 }]);
  });
});
