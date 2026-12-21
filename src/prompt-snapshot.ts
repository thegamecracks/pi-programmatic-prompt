/** Prompt snapshot contract, deep-freeze cloning, and strict validation for saved preview fixtures. */
import type {
  NormalizedBuildSystemPromptOptions,
  Skill,
  SourceInfo,
} from "@earendil-works/pi-coding-agent";

/**
 * Deep-frozen, plain-data input passed to a prompt spec on the first turn of an extension runtime.
 * Built by the extension from Pi's runtime events or by `parsePromptSnapshot()` from a fixture.
 */
export interface PromptSnapshot {
  /** Chained default system prompt Pi rendered at the start of the extension runtime. */
  readonly basePrompt: string;
  /** Normalized structured prompt options describing tools, context files, skills, and model. */
  readonly options: NormalizedBuildSystemPromptOptions;
  /** Pi agent config directory containing `programmatic-prompt.ts`. */
  readonly agentDir: string;
}

/** Allowed top-level properties of a serialized snapshot. */
const SNAPSHOT_KEYS = ["basePrompt", "options", "agentDir"] as const;
/** Allowed properties of `PromptSnapshot.options`. */
const OPTION_KEYS = [
  "customPrompt",
  "forceSystemPrompt",
  "selectedTools",
  "hiddenTools",
  "toolSnippets",
  "toolGuidelines",
  "promptGuidelines",
  "appendSystemPrompt",
  "sections",
  "model",
  "cwd",
  "contextFiles",
  "skills",
] as const;
/** Allowed properties of an entry in `options.contextFiles`. */
const CONTEXT_FILE_KEYS = ["path", "content"] as const;
/** Allowed properties of an entry in `options.skills`. */
const SKILL_KEYS = [
  "name",
  "description",
  "filePath",
  "baseDir",
  "sourceInfo",
  "disableModelInvocation",
] as const;
/** Allowed properties of `Skill.sourceInfo`. */
const SOURCE_INFO_KEYS = ["path", "source", "scope", "origin", "baseDir", "changelogPath"] as const;
/** Allowed properties of `options.model`. */
const MODEL_KEYS = ["id", "name", "provider"] as const;
/** Accepted values of `SourceInfo.scope`. */
const SOURCE_SCOPES: readonly SourceInfo["scope"][] = ["user", "project", "temporary"];
/** Accepted values of `SourceInfo.origin`. */
const SOURCE_ORIGINS: readonly SourceInfo["origin"][] = ["package", "top-level"];

/** Recursively freezes `value` and every reachable object child, returning the same value. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

/**
 * Clone a trusted runtime snapshot and deep-freeze the copy so specs cannot mutate shared state.
 * `parsePromptSnapshot()` is the strict validation seam for external fixtures.
 */
export function createPromptSnapshot(input: PromptSnapshot): PromptSnapshot {
  return deepFreeze(structuredClone(input));
}

/** Narrow `value` to a non-null, non-array object record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Throw unless `value` is a plain record, returning it narrowed. */
function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Invalid prompt snapshot: ${label} must be an object.`);
  return value;
}

/** Throw when `record` has a property not listed in `allowed`. */
function expectKnownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      throw new Error(`Invalid prompt snapshot: unknown property ${label}.${key}.`);
    }
  }
}

/** Validate that `value` is a string and return it. */
function expectString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid prompt snapshot: ${label} must be a string.`);
  }
  return value;
}

/** Validate an optional string, returning `undefined` when absent. */
function expectOptionalString(value: unknown, label: string): string | undefined {
  return value === undefined ? undefined : expectString(value, label);
}

/** Validate that `value` is a boolean and return it. */
function expectBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`Invalid prompt snapshot: ${label} must be a boolean.`);
  }
  return value;
}

/** Validate that `value` is one of `allowed` and return the matching entry. */
function expectEnum<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value !== "string") {
    throw new Error(`Invalid prompt snapshot: ${label} must be a string.`);
  }
  const match = allowed.find((entry) => entry === value);
  if (match === undefined) {
    throw new Error(`Invalid prompt snapshot: ${label} must be one of: ${allowed.join(", ")}.`);
  }
  return match;
}

/** Validate that `value` is an array and return it. */
function expectArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid prompt snapshot: ${label} must be an array.`);
  }
  return value;
}

/** Validate an array where every entry is a string, reporting the first bad index. */
function expectStringArray(value: unknown, label: string): string[] {
  return expectArray(value, label).map((entry, index) => expectString(entry, `${label}[${index}]`));
}

/** Validate a record whose properties are all strings, returning a fresh copy. */
function expectStringRecord(value: unknown, label: string): Record<string, string> {
  const record = expectRecord(value, label);
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(record)) {
    result[key] = expectString(entry, `${label}.${key}`);
  }
  return result;
}

/** Validate a record of string arrays, returning a fresh copy. */
function expectStringArrayRecord(value: unknown, label: string): Record<string, string[]> {
  const record = expectRecord(value, label);
  const result: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(record)) {
    result[key] = expectStringArray(entry, `${label}.${key}`);
  }
  return result;
}

/** Strictly validate the optional `options.model` shape. */
function validateModel(value: unknown): NonNullable<NormalizedBuildSystemPromptOptions["model"]> {
  const model = expectRecord(value, "options.model");
  expectKnownKeys(model, MODEL_KEYS, "options.model");
  return {
    id: expectString(model["id"], "options.model.id"),
    name: expectString(model["name"], "options.model.name"),
    provider: expectString(model["provider"], "options.model.provider"),
  };
}

/** Strictly validate skill source metadata, including enum fields and optional paths. */
function validateSourceInfo(value: unknown, label: string): SourceInfo {
  const sourceInfo = expectRecord(value, label);
  expectKnownKeys(sourceInfo, SOURCE_INFO_KEYS, label);
  const baseDir = expectOptionalString(sourceInfo["baseDir"], `${label}.baseDir`);
  const changelogPath = expectOptionalString(sourceInfo["changelogPath"], `${label}.changelogPath`);
  return {
    path: expectString(sourceInfo["path"], `${label}.path`),
    source: expectString(sourceInfo["source"], `${label}.source`),
    scope: expectEnum(sourceInfo["scope"], SOURCE_SCOPES, `${label}.scope`),
    origin: expectEnum(sourceInfo["origin"], SOURCE_ORIGINS, `${label}.origin`),
    ...(baseDir !== undefined ? { baseDir } : {}),
    ...(changelogPath !== undefined ? { changelogPath } : {}),
  };
}

/** Strictly validate an entry of `options.skills`. */
function validateSkill(value: unknown, label: string): Skill {
  const skill = expectRecord(value, label);
  expectKnownKeys(skill, SKILL_KEYS, label);
  return {
    name: expectString(skill["name"], `${label}.name`),
    description: expectString(skill["description"], `${label}.description`),
    filePath: expectString(skill["filePath"], `${label}.filePath`),
    baseDir: expectString(skill["baseDir"], `${label}.baseDir`),
    disableModelInvocation: expectBoolean(
      skill["disableModelInvocation"],
      `${label}.disableModelInvocation`,
    ),
    sourceInfo: validateSourceInfo(skill["sourceInfo"], `${label}.sourceInfo`),
  };
}

/** Strictly validate an entry of `options.contextFiles`. */
function validateContextFile(value: unknown, label: string): { path: string; content: string } {
  const file = expectRecord(value, label);
  expectKnownKeys(file, CONTEXT_FILE_KEYS, label);
  return {
    path: expectString(file["path"], `${label}.path`),
    content: expectString(file["content"], `${label}.content`),
  };
}

/** Strictly validate and reconstruct the normalized prompt options object. */
function validateOptions(value: unknown): NormalizedBuildSystemPromptOptions {
  const options = expectRecord(value, "options");
  expectKnownKeys(options, OPTION_KEYS, "options");
  const customPrompt = expectOptionalString(options["customPrompt"], "options.customPrompt");
  const forceSystemPrompt = expectOptionalString(
    options["forceSystemPrompt"],
    "options.forceSystemPrompt",
  );
  const model = options["model"] === undefined ? undefined : validateModel(options["model"]);
  const validated: NormalizedBuildSystemPromptOptions = {
    cwd: expectString(options["cwd"], "options.cwd"),
    selectedTools: expectStringArray(options["selectedTools"], "options.selectedTools"),
    hiddenTools: expectStringArray(options["hiddenTools"], "options.hiddenTools"),
    toolSnippets: expectStringRecord(options["toolSnippets"], "options.toolSnippets"),
    toolGuidelines: expectStringArrayRecord(options["toolGuidelines"], "options.toolGuidelines"),
    promptGuidelines: expectStringArray(options["promptGuidelines"], "options.promptGuidelines"),
    appendSystemPrompt: expectString(options["appendSystemPrompt"], "options.appendSystemPrompt"),
    sections: expectStringRecord(options["sections"], "options.sections"),
    contextFiles: expectArray(options["contextFiles"], "options.contextFiles").map((entry, index) =>
      validateContextFile(entry, `options.contextFiles[${index}]`),
    ),
    skills: expectArray(options["skills"], "options.skills").map((entry, index) =>
      validateSkill(entry, `options.skills[${index}]`),
    ),
    ...(customPrompt !== undefined ? { customPrompt } : {}),
    ...(forceSystemPrompt !== undefined ? { forceSystemPrompt } : {}),
    ...(model !== undefined ? { model } : {}),
  };
  return validated;
}

/**
 * Strict validation seam for saved preview fixtures. Checks the required shape and enum values,
 * rejects unknown properties on structured objects, and returns a frozen snapshot.
 */
export function parsePromptSnapshot(value: unknown): PromptSnapshot {
  const snapshot = expectRecord(value, "snapshot");
  expectKnownKeys(snapshot, SNAPSHOT_KEYS, "snapshot");
  return createPromptSnapshot({
    basePrompt: expectString(snapshot["basePrompt"], "basePrompt"),
    options: validateOptions(snapshot["options"]),
    agentDir: expectString(snapshot["agentDir"], "agentDir"),
  });
}
