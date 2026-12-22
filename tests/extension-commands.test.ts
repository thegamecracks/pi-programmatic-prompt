import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { ExtensionAPI, ExtensionCommandContext, Theme } from "@earendil-works/pi-coding-agent";

import { registerProgrammaticPromptCommand } from "../src/extension-commands.ts";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const DOCS_ROOT = join(REPO_DIR, "docs");
const REQUIRED_DOCS = [
  "how-to/setup-with-agent.md",
  "reference/prompt-snapshot.md",
  "reference/return-contract.md",
  "how-to/customize-prompt-sections.md",
  "examples/programmatic-prompt.md",
  "how-to/capture-and-check-live-prompt.md",
  "how-to/troubleshoot-live-spec.md",
];
const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

const theme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
} as unknown as Theme;

interface Notification {
  message: string;
  type: "info" | "warning" | "error" | undefined;
}

interface CompletionItem {
  value: string;
  label: string;
  description?: string;
}

type CommandHandler = (args: string, ctx: ExtensionCommandContext) => Promise<void>;
type ArgumentCompletions = (prefix: string) => CompletionItem[] | null;

function registerExtensionCommand(options: { docsRoot?: string; agentDir?: string } = {}) {
  let renderer:
    | ((
        entry: { data?: unknown },
        options: { expanded: boolean },
        theme: Theme,
      ) => { render(width: number): readonly string[]; invalidate(): void })
    | undefined;
  let handler: CommandHandler | undefined;
  let getArgumentCompletions: ArgumentCompletions | undefined;
  const sentUserMessages: string[] = [];
  let activateBuildToolCalls = 0;
  const pi = {
    registerEntryRenderer(_type: string, registered: typeof renderer) {
      renderer = registered;
    },
    registerCommand(
      _name: string,
      registered: {
        description?: string;
        getArgumentCompletions?: ArgumentCompletions;
        handler: CommandHandler;
      },
    ) {
      handler = registered.handler;
      getArgumentCompletions = registered.getArgumentCompletions;
    },
    sendUserMessage(content: string) {
      sentUserMessages.push(content);
    },
  } as unknown as ExtensionAPI;

  registerProgrammaticPromptCommand(
    pi,
    {
      getLatestSnapshot: () => undefined,
      getActivePrompt: () => ({ resolved: false }),
    },
    options.agentDir ?? "/tmp/agent",
    {
      docsRoot: options.docsRoot ?? DOCS_ROOT,
      activateBuildTool: () => {
        activateBuildToolCalls += 1;
      },
    },
  );
  assert.ok(renderer);
  assert.ok(handler);
  assert.ok(getArgumentCompletions);
  return {
    renderer,
    handler,
    getArgumentCompletions,
    sentUserMessages,
    getActivateBuildToolCalls: () => activateBuildToolCalls,
  };
}

function makeCommandContext(notifications: Notification[]): ExtensionCommandContext {
  return {
    waitForIdle: () => Promise.resolve(undefined),
    ui: {
      notify(message: string, type?: "info" | "warning" | "error") {
        notifications.push({ message, type });
      },
    },
  } as unknown as ExtensionCommandContext;
}

describe("latest spec preview entry renderer", () => {
  test("renders a collapsed header and expands to the prompt", () => {
    const { renderer } = registerExtensionCommand();

    const collapsed = renderer(
      { data: { content: "LINE ONE\nLINE TWO" } },
      { expanded: false },
      theme,
    );
    assert.deepEqual(collapsed.render(80), ["Latest spec preview (2 lines, Ctrl+O to expand)"]);
    collapsed.invalidate();

    const expanded = renderer(
      { data: { content: "LINE ONE\nLINE TWO" } },
      { expanded: true },
      theme,
    );
    assert.deepEqual(expanded.render(80), [
      "Latest spec preview (Ctrl+O to collapse)",
      "",
      "LINE ONE",
      "LINE TWO",
    ]);
  });

  test("renders malformed entry data as an empty preview", () => {
    const { renderer } = registerExtensionCommand();

    const component = renderer({ data: { content: 42 } }, { expanded: true }, theme);

    assert.deepEqual(component.render(80), ["Latest spec preview (Ctrl+O to collapse)", "", ""]);
  });
});

describe("programmatic-prompt argument completions", () => {
  test("offers all subcommands with descriptions", () => {
    const { getArgumentCompletions } = registerExtensionCommand();

    const items = getArgumentCompletions("");

    assert.deepEqual(
      items?.map((item) => ({ value: item.value, label: item.label })),
      [
        { value: "check ", label: "check" },
        { value: "echo ", label: "echo" },
        { value: "build ", label: "build" },
      ],
    );
    assert.ok(
      items?.every((item) => typeof item.description === "string" && item.description.trim()),
      "every subcommand should show a description",
    );
  });

  test("filters subcommands fuzzily", () => {
    const { getArgumentCompletions } = registerExtensionCommand();

    assert.deepEqual(
      ["ech", "chk", "bu", "nope"].map(
        (prefix) => getArgumentCompletions(prefix)?.map((item) => item.label) ?? null,
      ),
      [["echo"], ["check"], ["build"], null],
    );
  });

  test("stops offering completions after arguments start", () => {
    const { getArgumentCompletions } = registerExtensionCommand();

    assert.equal(getArgumentCompletions("build omit docs"), null);
  });
});

describe("programmatic-prompt build command", () => {
  test("sends the local-docs workflow, registers the tool, and includes an optional request", async () => {
    const { handler, sentUserMessages, getActivateBuildToolCalls } = registerExtensionCommand();
    const notifications: Notification[] = [];
    const ctx = makeCommandContext(notifications);

    assert.equal(getActivateBuildToolCalls(), 0);
    await handler("build", ctx);

    assert.equal(getActivateBuildToolCalls(), 1);
    assert.equal(sentUserMessages.length, 1);
    assert.equal(notifications[0]?.type, "info");
    assert.match(notifications[0]?.message ?? "", /sent to the agent/);
    const kickoff = sentUserMessages[0] ?? "";
    assert.ok(kickoff.includes(`What would you like to change about the system prompt?`));
    assert.ok(kickoff.includes(DOCS_ROOT));
    for (const doc of REQUIRED_DOCS) {
      assert.ok(kickoff.includes(join(DOCS_ROOT, doc)));
    }
    assert.match(kickoff, /<agent-dir> is: \/tmp\/agent/);
    assert.ok(kickoff.includes("/tmp/agent/programmatic-prompt.ts"));
    assert.match(kickoff, /show_programmatic_prompt/);
    assert.ok(!kickoff.includes("/programmatic-prompt echo"));
    assert.ok(!kickoff.includes("Send to agent"));
    assert.match(kickoff, /\/new/);
    assert.match(kickoff, /\/reload/);
    assert.match(kickoff, /prefix cache/);

    await handler("build shorten the skills section", ctx);

    assert.equal(getActivateBuildToolCalls(), 2);
    assert.equal(sentUserMessages.length, 2);
    const requested = sentUserMessages[1] ?? "";
    assert.match(requested, /shorten the skills section/);
    assert.ok(!requested.includes("What would you like to change about the system prompt?"));
  });

  test("reports missing local docs without registering the tool or messaging the agent", async () => {
    const docsRoot = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-missing-docs-"));
    tempRoots.push(docsRoot);
    const { handler, sentUserMessages, getActivateBuildToolCalls } = registerExtensionCommand({
      docsRoot,
    });
    const notifications: Notification[] = [];

    await handler("build", makeCommandContext(notifications));

    assert.equal(getActivateBuildToolCalls(), 0);
    assert.deepEqual(sentUserMessages, []);
    assert.equal(notifications[0]?.type, "error");
    assert.match(notifications[0]?.message ?? "", /missing/i);
    assert.match(notifications[0]?.message ?? "", /how-to\/setup-with-agent\.md/);
  });
});
