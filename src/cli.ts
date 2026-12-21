#!/usr/bin/env bun
/**
 * Offline preview CLI: validate a saved snapshot fixture, resolve its prompt spec, and print the
 * resulting prompt without starting a Pi session or using the network.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createPromptSession } from "./prompt-session.ts";
import { parsePromptSnapshot } from "./prompt-snapshot.ts";

/** Help text printed for `--help` and argument errors. */
const USAGE = `Usage: programmatic-prompt preview <snapshot.json>

Runs the prompt spec at <snapshot.agentDir>/programmatic-prompt.ts against a
saved snapshot fixture and prints the resolved prompt.

Options:
  -h, --help   Show this help`;

/** Parsed command-line options for the preview CLI. */
export interface CliOptions {
  /** Resolved path to the snapshot fixture; empty when `help` is true. */
  snapshotPath: string;
  /** Whether to print usage instead of running a preview. */
  help: boolean;
}

/**
 * Parse CLI arguments, accepting only `preview <snapshot.json>` plus `-h`/`--help`.
 *
 * @param argv Arguments after the executable path.
 * @returns The parsed command-line options.
 * @throws Error with a user-facing message when an argument is invalid.
 */
export function parseCliArgs(argv: string[]): CliOptions {
  let help = false;
  const positional: string[] = [];

  for (const arg of argv) {
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positional.push(arg);
  }

  if (help) {
    return { snapshotPath: "", help: true };
  }
  if (positional.length === 0) {
    throw new Error("Missing command. Expected: preview <snapshot.json>");
  }
  const command = positional[0];
  if (command !== "preview") {
    throw new Error(`Unknown command "${command ?? ""}". Expected: preview`);
  }
  if (positional.length < 2) {
    throw new Error("Missing snapshot path. Expected: preview <snapshot.json>");
  }
  if (positional.length > 2) {
    throw new Error(`Unexpected extra argument: ${positional[2] ?? ""}`);
  }
  return { snapshotPath: resolve(positional[1] ?? ""), help: false };
}

/**
 * Append a newline when `text` does not already end with one.
 *
 * @param text Prompt text to terminate.
 * @returns `text` ending with a single newline.
 */
function ensureTrailingNewline(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}

/**
 * Run the preview CLI: validate the fixture, resolve the spec once, write the prompt to stdout, and
 * report errors on stderr with a nonzero exit code.
 */
async function main(): Promise<void> {
  let options: CliOptions;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n\n${USAGE}\n`);
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }

  try {
    const raw = readFileSync(options.snapshotPath, "utf8");
    const snapshot = parsePromptSnapshot(JSON.parse(raw) as unknown);
    const session = createPromptSession();
    const resolution = await session.resolveSessionPrompt(snapshot);

    process.stdout.write(ensureTrailingNewline(resolution.prompt ?? snapshot.basePrompt));
    if (resolution.error) {
      process.stderr.write(`Error: ${resolution.error.message}\n`);
      process.exitCode = 1;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    process.exitCode = 1;
  }
}

/** True when this module is executed directly rather than imported by tests. */
const isEntrypoint =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(dirname(fileURLToPath(import.meta.url)), "cli.ts");

if (isEntrypoint) {
  await main();
}
