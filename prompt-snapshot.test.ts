import { describe, test } from "bun:test";
import assert from "node:assert/strict";

import {
  createPromptSnapshot,
  parsePromptSnapshot,
  type PromptSnapshot,
} from "./prompt-snapshot.ts";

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
    const input = makeSnapshot({
      options: {
        ...makeSnapshot().options,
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
              baseDir: "/tmp/agent/skills/skill",
              changelogPath: "/tmp/agent/skills/skill/CHANGELOG.md",
            },
          },
        ],
      },
    });

    const parsed = parsePromptSnapshot(input);

    assert.deepEqual(parsed, input);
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
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, selectedTools: "read" },
        }),
      /selectedTools must be an array/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, selectedTools: [1] },
        }),
      /selectedTools\[0\] must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, customPrompt: 1 },
        }),
      /customPrompt must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, forceSystemPrompt: false },
        }),
      /forceSystemPrompt must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, model: { id: "model-id", name: "Model" } },
        }),
      /options\.model\.provider must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
            contextFiles: [{ path: "/a", content: "x" }],
            skills: [{ name: "bad" }],
          },
        }),
      /skills\[0\]\.description must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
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
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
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

  test("rejects unknown properties on structured objects", () => {
    assert.throws(
      () => parsePromptSnapshot({ ...makeSnapshot(), extra: true }),
      /unknown property snapshot\.extra/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: { ...makeSnapshot().options, extra: true },
        }),
      /unknown property options\.extra/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
            model: { id: "model-id", name: "Model", provider: "provider", extra: true },
          },
        }),
      /unknown property options\.model\.extra/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
            contextFiles: [{ path: "/a", content: "x", extra: true }],
          },
        }),
      /unknown property options\.contextFiles\[0\]\.extra/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
            skills: [
              {
                name: "skill",
                description: "A skill.",
                filePath: "/tmp/SKILL.md",
                baseDir: "/tmp",
                disableModelInvocation: false,
                sourceInfo: {
                  path: "/tmp/SKILL.md",
                  source: "local",
                  scope: "user",
                  origin: "top-level",
                },
                extra: true,
              },
            ],
          },
        }),
      /unknown property options\.skills\[0\]\.extra/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot({
          ...makeSnapshot(),
          options: {
            ...makeSnapshot().options,
            skills: [
              {
                name: "skill",
                description: "A skill.",
                filePath: "/tmp/SKILL.md",
                baseDir: "/tmp",
                disableModelInvocation: false,
                sourceInfo: {
                  path: "/tmp/SKILL.md",
                  source: "local",
                  scope: "user",
                  origin: "top-level",
                  extra: true,
                },
              },
            ],
          },
        }),
      /unknown property options\.skills\[0\]\.sourceInfo\.extra/,
    );
  });

  test("rejects invalid source metadata and optional fields", () => {
    const withSourceInfo = (sourceInfo: Record<string, unknown>): unknown => ({
      ...makeSnapshot(),
      options: {
        ...makeSnapshot().options,
        skills: [
          {
            name: "skill",
            description: "A skill.",
            filePath: "/tmp/SKILL.md",
            baseDir: "/tmp",
            disableModelInvocation: false,
            sourceInfo,
          },
        ],
      },
    });

    assert.throws(
      () =>
        parsePromptSnapshot(
          withSourceInfo({ path: "/tmp/SKILL.md", source: "local", scope: 1, origin: "package" }),
        ),
      /sourceInfo\.scope must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot(
          withSourceInfo({
            path: "/tmp/SKILL.md",
            source: "local",
            scope: "global",
            origin: "package",
          }),
        ),
      /sourceInfo\.scope must be one of: user, project, temporary/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot(
          withSourceInfo({
            path: "/tmp/SKILL.md",
            source: "local",
            scope: "user",
            origin: "unknown",
          }),
        ),
      /sourceInfo\.origin must be one of: package, top-level/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot(
          withSourceInfo({
            path: "/tmp/SKILL.md",
            source: "local",
            scope: "user",
            origin: "package",
            baseDir: 1,
          }),
        ),
      /sourceInfo\.baseDir must be a string/,
    );
    assert.throws(
      () =>
        parsePromptSnapshot(
          withSourceInfo({
            path: "/tmp/SKILL.md",
            source: "local",
            scope: "user",
            origin: "package",
            changelogPath: 1,
          }),
        ),
      /sourceInfo\.changelogPath must be a string/,
    );
  });
});
