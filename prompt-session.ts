import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { NormalizedBuildSystemPromptOptions } from "@earendil-works/pi-coding-agent";

export interface PromptSnapshotInput {
  basePrompt: string;
  options: NormalizedBuildSystemPromptOptions;
  agentDir: string;
}

export interface PromptSnapshot {
  readonly basePrompt: string;
  readonly options: NormalizedBuildSystemPromptOptions;
  readonly agentDir: string;
}

export type PromptSource = "spec" | "base" | "fallback";

export interface PromptResolution {
  readonly prompt: string;
  readonly source: PromptSource;
  readonly error?: Error;
}

export interface PromptSession {
  resolve(snapshot: PromptSnapshot): Promise<PromptResolution>;
}

const PROMPT_SPEC_FILENAME = "programmatic-prompt.ts";

function specPathFor(agentDir: string): string {
  return join(agentDir, PROMPT_SPEC_FILENAME);
}

let importSequence = 0;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
  }
  return value;
}

export function createPromptSnapshot(input: PromptSnapshotInput): PromptSnapshot {
  return deepFreeze(structuredClone(input));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function expectRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Invalid prompt snapshot: ${label} must be an object.`);
  return value;
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`Invalid prompt snapshot: ${label} must be a string.`);
  }
  return value;
}

function expectArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid prompt snapshot: ${label} must be an array.`);
  }
  return value;
}

function expectStringArray(value: unknown, label: string): void {
  expectArray(value, label).forEach((entry, index) => {
    expectString(entry, `${label}[${index}]`);
  });
}

function expectStringRecord(value: unknown, label: string): void {
  const record = expectRecord(value, label);
  for (const [key, entry] of Object.entries(record)) {
    expectString(entry, `${label}.${key}`);
  }
}

function expectStringArrayRecord(value: unknown, label: string): void {
  const record = expectRecord(value, label);
  for (const [key, entry] of Object.entries(record)) {
    expectStringArray(entry, `${label}.${key}`);
  }
}

function validateOptions(value: unknown): NormalizedBuildSystemPromptOptions {
  const options = expectRecord(value, "options");
  expectString(options["cwd"], "options.cwd");
  expectStringArray(options["selectedTools"], "options.selectedTools");
  expectStringArray(options["hiddenTools"], "options.hiddenTools");
  expectStringRecord(options["toolSnippets"], "options.toolSnippets");
  expectStringArrayRecord(options["toolGuidelines"], "options.toolGuidelines");
  expectStringArray(options["promptGuidelines"], "options.promptGuidelines");
  expectString(options["appendSystemPrompt"], "options.appendSystemPrompt");
  expectStringRecord(options["sections"], "options.sections");

  if (options["customPrompt"] !== undefined) {
    expectString(options["customPrompt"], "options.customPrompt");
  }
  if (options["forceSystemPrompt"] !== undefined) {
    expectString(options["forceSystemPrompt"], "options.forceSystemPrompt");
  }
  if (options["model"] !== undefined) {
    const model = expectRecord(options["model"], "options.model");
    expectString(model["id"], "options.model.id");
    expectString(model["name"], "options.model.name");
    expectString(model["provider"], "options.model.provider");
  }

  expectArray(options["contextFiles"], "options.contextFiles").forEach((entry, index) => {
    const file = expectRecord(entry, `options.contextFiles[${index}]`);
    expectString(file["path"], `options.contextFiles[${index}].path`);
    expectString(file["content"], `options.contextFiles[${index}].content`);
  });

  expectArray(options["skills"], "options.skills").forEach((entry, index) => {
    const skill = expectRecord(entry, `options.skills[${index}]`);
    expectString(skill["name"], `options.skills[${index}].name`);
    expectString(skill["description"], `options.skills[${index}].description`);
    expectString(skill["filePath"], `options.skills[${index}].filePath`);
    expectString(skill["baseDir"], `options.skills[${index}].baseDir`);
    if (typeof skill["disableModelInvocation"] !== "boolean") {
      throw new Error(
        `Invalid prompt snapshot: options.skills[${index}].disableModelInvocation must be a boolean.`,
      );
    }
    const sourceInfo = expectRecord(skill["sourceInfo"], `options.skills[${index}].sourceInfo`);
    expectString(sourceInfo["path"], `options.skills[${index}].sourceInfo.path`);
    expectString(sourceInfo["source"], `options.skills[${index}].sourceInfo.source`);
    expectString(sourceInfo["scope"], `options.skills[${index}].sourceInfo.scope`);
    expectString(sourceInfo["origin"], `options.skills[${index}].sourceInfo.origin`);
  });

  return options as unknown as NormalizedBuildSystemPromptOptions;
}

export function parsePromptSnapshot(value: unknown): PromptSnapshot {
  const snapshot = expectRecord(value, "snapshot");
  return createPromptSnapshot({
    basePrompt: expectString(snapshot["basePrompt"], "basePrompt"),
    options: validateOptions(snapshot["options"]),
    agentDir: expectString(snapshot["agentDir"], "agentDir"),
  });
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function withSpecLocation(error: unknown, specPath: string): Error {
  const normalized = toError(error);
  if (normalized.message.includes(specPath)) return normalized;
  return new Error(`Prompt spec at ${specPath} failed: ${normalized.message}`, {
    cause: normalized,
  });
}

async function importSpec(specPath: string): Promise<unknown> {
  const url = new URL(pathToFileURL(specPath).href);
  // Bun caches dynamic imports by URL. A unique query string ensures each
  // extension runtime re-evaluates the spec file after `/reload`.
  importSequence += 1;
  url.searchParams.set("v", String(importSequence));
  return await import(url.href);
}

async function resolveOnce(specPath: string, snapshot: PromptSnapshot): Promise<PromptResolution> {
  if (!existsSync(specPath)) {
    return { prompt: snapshot.basePrompt, source: "base" };
  }

  try {
    const imported = await importSpec(specPath);
    if (!isRecord(imported) || typeof imported["default"] !== "function") {
      throw new Error(`Prompt spec ${specPath} must default-export a function.`);
    }

    const spec = imported["default"] as (input: PromptSnapshot) => unknown;
    const result: unknown = await spec(snapshot);
    if (result === undefined || result === null) {
      return { prompt: snapshot.basePrompt, source: "base" };
    }
    if (typeof result !== "string") {
      throw new Error(
        `Prompt spec ${specPath} must return a string, undefined, or null; received ${typeof result}.`,
      );
    }
    return { prompt: result, source: "spec" };
  } catch (error) {
    return {
      prompt: snapshot.basePrompt,
      source: "fallback",
      error: withSpecLocation(error, specPath),
    };
  }
}

export function createPromptSession(): PromptSession {
  let cached: Promise<PromptResolution> | undefined;

  return {
    resolve(snapshot) {
      const specPath = specPathFor(snapshot.agentDir);
      cached ??= resolveOnce(specPath, deepFreeze(structuredClone(snapshot)));
      return cached;
    },
  };
}
