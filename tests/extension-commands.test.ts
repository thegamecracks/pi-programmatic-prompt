import { describe, test } from "bun:test";
import assert from "node:assert/strict";

import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";

import { registerProgrammaticPromptCommand } from "../src/extension-commands.ts";

const theme = {
  fg: (_color: string, text: string) => text,
  bold: (text: string) => text,
} as unknown as Theme;

function registerRenderer() {
  let renderer:
    | ((
        entry: { data?: unknown },
        options: { expanded: boolean },
        theme: Theme,
      ) => { render(width: number): readonly string[]; invalidate(): void })
    | undefined;
  const pi = {
    registerEntryRenderer(_type: string, registered: typeof renderer) {
      renderer = registered;
    },
    registerCommand() {},
  } as unknown as ExtensionAPI;

  registerProgrammaticPromptCommand(
    pi,
    {
      getLatestSnapshot: () => undefined,
      getActivePrompt: () => ({ resolved: false }),
    },
    "/tmp/agent",
  );
  assert.ok(renderer);
  return renderer;
}

describe("latest spec preview entry renderer", () => {
  test("renders a collapsed header and expands to the prompt", () => {
    const renderer = registerRenderer();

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
    const renderer = registerRenderer();

    const component = renderer({ data: { content: 42 } }, { expanded: true }, theme);

    assert.deepEqual(component.render(80), ["Latest spec preview (Ctrl+O to collapse)", "", ""]);
  });
});
