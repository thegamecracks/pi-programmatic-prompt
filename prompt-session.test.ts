import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createPromptSession,
  createPromptSnapshot,
  parsePromptSnapshot,
  type PromptSnapshot,
  type PromptSnapshotInput,
} from "./prompt-session.ts";

const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

function makeInput(overrides: Partial<PromptSnapshotInput> = {}): PromptSnapshotInput {
  return {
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
  };
}

function makeSnapshot(overrides: Partial<PromptSnapshotInput> = {}): PromptSnapshot {
  return createPromptSnapshot(makeInput(overrides));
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

describe("prompt snapshot", () => {
  test("round-trips a JSON fixture and freezes its data", () => {
    const original = makeSnapshot();
    const parsed = parsePromptSnapshot(JSON.parse(JSON.stringify(original)));

    assert.deepEqual(parsed, original);
    assert.equal(Object.isFrozen(parsed), true);
    assert.equal(Object.isFrozen(parsed.options), true);
    assert.equal(Object.isFrozen(parsed.options.selectedTools), true);
  });

  test("round-trips optional prompt options and nested data", () => {
    const input = makeInput({
      options: {
        ...makeInput().options,
        customPrompt: "CUSTOM",
        forceSystemPrompt: "FORCED",
        model: { id: "model-id", name: "Model", provider: "provider" },
        contextFiles: [{ path: "/tmp/project/README.md", content: "# Project" }],
        skills: [
          {
            name: "skill",
            description: "A skill.",
            filePath: "/tmp/agent/skills/skill/SKILL.md",
            baseDir: "/tmp/agent/skills/skill",
            disableModelInvocation: false,
            sourceInfo: {
              path: "/tmp/agent/skills/skill/SKILL.md",
              source: "local",
              scope: "user",
              origin: "package",
            },
          },
        ],
      },
    });

    const parsed = parsePromptSnapshot(input);

    assert.deepEqual(parsed, createPromptSnapshot(input));
    assert.equal(Object.isFrozen(parsed.options.model), true);
    assert.equal(Object.isFrozen(parsed.options.skills[0]), true);
  });

  test("rejects malformed snapshots", () => {
    assert.throws(() => parsePromptSnapshot(null), /snapshot must be an object/);
    assert.throws(
      () => parsePromptSnapshot({ basePrompt: 1, agentDir: "/a", options: {} }),
      /basePrompt must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: { ...makeInput().options, selectedTools: "read" },
        }),
      /selectedTools must be an array/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: { ...makeInput().options, selectedTools: [1] },
        }),
      /selectedTools\[0\] must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: { ...makeInput().options, customPrompt: 1 },
        }),
      /customPrompt must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: { ...makeInput().options, forceSystemPrompt: false },
        }),
      /forceSystemPrompt must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: { ...makeInput().options, model: { id: "model-id", name: "Model" } },
        }),
      /options\.model\.provider must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: {
            ...makeInput().options,
            contextFiles: [{ path: "/a", content: "x" }],
            skills: [{ name: "bad" }],
          },
        }),
      /skills\[0\]\.description must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: {
            ...makeInput().options,
            skills: [
              {
                name: "skill",
                description: "A skill.",
                filePath: "/tmp/SKILL.md",
                baseDir: "/tmp",
                disableModelInvocation: "no",
              },
            ],
          },
        }),
      /disableModelInvocation must be a boolean/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeInput(),
          options: {
            ...makeInput().options,
            skills: [
              {
                name: "skill",
                description: "A skill.",
                filePath: "/tmp/SKILL.md",
                baseDir: "/tmp",
                disableModelInvocation: false,
                sourceInfo: { path: "/tmp/SKILL.md", source: "local", scope: "user" },
              },
            ],
          },
        }),
      /sourceInfo\.origin must be a string/,
    );
  });
});

describe("createPromptSession", () => {
  test("passes through the base prompt when the spec is missing", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();

    const resolution = await session.resolve(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, { prompt: "BASE PROMPT", source: "base" });
  });

  test("returns the authored string, including an empty string", async () => {
    const dir = makeTempDir();
    const session = createPromptSession();
    writeSpec(dir, `export default () => "AUTHORED";`);

    const resolution = await session.resolve(makeSnapshot({ agentDir: dir }));

    assert.deepEqual(resolution, { prompt: "AUTHORED", source: "spec" });

    const emptySession = createPromptSession();
    writeSpec(dir, `export default () => "";`);
    const emptyResolution = await emptySession.resolve(makeSnapshot({ agentDir: dir }));
    assert.deepEqual(emptyResolution, { prompt: "", source: "spec" });
  });

  test("treats undefined and null returns as pass-through", async () => {
    const dir = makeTempDir();

    const undefinedSession = createPromptSession();
    writeSpec(dir, `export default async () => undefined;`);
    assert.deepEqual(await undefinedSession.resolve(makeSnapshot({ agentDir: dir })), {
      prompt: "BASE PROMPT",
      source: "base",
    });

    const nullSession = createPromptSession();
    writeSpec(dir, `export default () => null;`);
    assert.deepEqual(await nullSession.resolve(makeSnapshot({ agentDir: dir })), {
      prompt: "BASE PROMPT",
      source: "base",
    });
  });

  test("falls back to the base prompt on invalid exports, returns, and throws", async () => {
    const dir = makeTempDir();
    const specPath = join(dir, "programmatic-prompt.ts");
    const snapshot = makeSnapshot({ agentDir: dir });

    const noDefault = createPromptSession();
    writeSpec(dir, `export const value = "x";`);
    const noDefaultResolution = await noDefault.resolve(snapshot);
    assert.equal(noDefaultResolution.prompt, "BASE PROMPT");
    assert.equal(noDefaultResolution.source, "fallback");
    assert.match(noDefaultResolution.error?.message ?? "", /default-export a function/);

    const nonString = createPromptSession();
    writeSpec(dir, `export default () => 42;`);
    const nonStringResolution = await nonString.resolve(snapshot);
    assert.equal(nonStringResolution.source, "fallback");
    assert.match(nonStringResolution.error?.message ?? "", /received number/);

    const throwing = createPromptSession();
    writeSpec(dir, `export default () => { throw new Error("boom"); };`);
    const throwingResolution = await throwing.resolve(snapshot);
    assert.equal(throwingResolution.source, "fallback");
    assert.equal(throwingResolution.prompt, "BASE PROMPT");
    assert.equal(throwingResolution.error?.message, `Prompt spec at ${specPath} failed: boom`);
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

    const resolution = await session.resolve(makeSnapshot({ agentDir: dir }));

    assert.equal(resolution.prompt, "true,true,true");
  });

  test("resolves once per session and re-evaluates in a fresh session", async () => {
    const dir = makeTempDir();
    const specPath = writeSpec(dir, `export default (snapshot) => "FIRST:" + snapshot.basePrompt;`);
    const session = createPromptSession();

    const first = await session.resolve(makeSnapshot({ agentDir: dir, basePrompt: "A" }));
    const cached = await session.resolve(makeSnapshot({ agentDir: dir, basePrompt: "B" }));
    assert.equal(first.prompt, "FIRST:A");
    assert.equal(cached.prompt, "FIRST:A");

    writeFileSync(specPath, `export default () => "SECOND";`);
    const freshSession = createPromptSession();
    const fresh = await freshSession.resolve(makeSnapshot({ agentDir: dir, basePrompt: "C" }));
    assert.equal(fresh.prompt, "SECOND");
  });
});
