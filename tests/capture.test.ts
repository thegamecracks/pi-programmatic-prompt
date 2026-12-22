import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CAPTURE_PATH_ENV, writeCapturedSnapshot } from "../src/capture.ts";
import { createPromptSnapshot } from "../src/index.ts";

const tempRoots: string[] = [];
const originalCapturePath = process.env[CAPTURE_PATH_ENV];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
  if (originalCapturePath === undefined) {
    delete process.env[CAPTURE_PATH_ENV];
  } else {
    process.env[CAPTURE_PATH_ENV] = originalCapturePath;
  }
});

describe("writeCapturedSnapshot", () => {
  test("writes the runtime snapshot to the capture path", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-capture-test-"));
    tempRoots.push(root);
    const capturePath = join(root, "snapshot.json");
    process.env[CAPTURE_PATH_ENV] = capturePath;
    const snapshot = createPromptSnapshot({
      basePrompt: "BASE",
      agentDir: "/tmp/agent",
      options: {
        selectedTools: [],
        hiddenTools: [],
        toolSnippets: {},
        toolGuidelines: {},
        promptGuidelines: [],
        appendSystemPrompt: "",
        sections: {},
        cwd: "/tmp/project",
        contextFiles: [],
        skills: [],
      },
    });

    writeCapturedSnapshot(snapshot);

    assert.deepEqual(JSON.parse(readFileSync(capturePath, "utf8")), snapshot);
  });

  test("does nothing when capture was not requested", () => {
    delete process.env[CAPTURE_PATH_ENV];

    writeCapturedSnapshot(
      createPromptSnapshot({
        basePrompt: "BASE",
        agentDir: "/tmp/agent",
        options: {
          selectedTools: [],
          hiddenTools: [],
          toolSnippets: {},
          toolGuidelines: {},
          promptGuidelines: [],
          appendSystemPrompt: "",
          sections: {},
          cwd: "/tmp/project",
          contextFiles: [],
          skills: [],
        },
      }),
    );
  });
});
