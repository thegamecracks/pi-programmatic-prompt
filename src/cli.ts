#!/usr/bin/env bun
/**
 * Prompt CLI: preview a saved snapshot, inspect live prompt layers in a network-free in-memory
 * session, or capture a real snapshot fixture for offline previews.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { resolvePromptSpec } from "./prompt-session.ts";
import { parsePromptSnapshot } from "./prompt-snapshot.ts";

/** Help text printed for `--help` and argument errors. */
const USAGE = `Usage: programmatic-prompt <command> [options]

Commands:
  preview <snapshot.json>          Resolve a saved snapshot fixture and print the prompt.
  check [extension|provider|both]  Print live prompt layers without network access (default: both).
  capture <snapshot.json>          Save the live snapshot the extension would receive.

Options:
  --cwd <dir>             Target working directory (default: current directory)
  --agent-dir <dir>       Pi config directory (default: Pi's agent directory)
  --model <provider/id>   Model identity used to build the prompt
  --no-extensions         Disable discovered/configured extensions
  --no-skills             Disable skill discovery
  --no-context-files      Disable AGENTS.md/CLAUDE.md discovery
  -h, --help              Show this help`;

/** Prompt layers accepted by the `check` command. */
export type LayerSelection = "extension" | "provider" | "both";

/** Live-session options shared by `check` and `capture`. */
export interface LiveCliOptions {
  /** Layer or layers printed by `check`. */
  selection: LayerSelection;
  /** Optional working directory override. */
  cwd?: string;
  /** Optional Pi config directory override. */
  agentDir?: string;
  /** Optional model identity override. */
  model?: string;
  /** Whether to disable discovered and configured extensions. */
  noExtensions: boolean;
  /** Whether to disable skill discovery. */
  noSkills: boolean;
  /** Whether to disable context-file discovery. */
  noContextFiles: boolean;
}

/** Parsed command-line options for the CLI. */
export type CliOptions =
  | { help: true }
  | { help: false; command: "preview"; snapshotPath: string }
  | { help: false; command: "check"; live: LiveCliOptions }
  | { help: false; command: "capture"; snapshotPath: string; live: LiveCliOptions };

/** Mutable state accumulated while parsing live-session flags. */
interface LiveArguments {
  /** Working directory override supplied with `--cwd`. */
  cwd: string | undefined;
  /** Pi config directory override supplied with `--agent-dir`. */
  agentDir: string | undefined;
  /** Model identity override supplied with `--model`. */
  model: string | undefined;
  /** Whether `--no-extensions` was supplied. */
  noExtensions: boolean;
  /** Whether `--no-skills` was supplied. */
  noSkills: boolean;
  /** Whether `--no-context-files` was supplied. */
  noContextFiles: boolean;
  /** Whether any live-only flag was supplied. */
  used: boolean;
}

/**
 * Build the live options after parsing.
 *
 * @param args Parsed live flags.
 * @param selection Layer selection for `check`.
 * @returns Normalized live command options.
 */
function liveOptions(args: LiveArguments, selection: LayerSelection): LiveCliOptions {
  return {
    selection,
    noExtensions: args.noExtensions,
    noSkills: args.noSkills,
    noContextFiles: args.noContextFiles,
    ...(args.cwd !== undefined ? { cwd: args.cwd } : {}),
    ...(args.agentDir !== undefined ? { agentDir: args.agentDir } : {}),
    ...(args.model !== undefined ? { model: args.model } : {}),
  };
}

/**
 * Read the value for a flag, accepting `--flag value` and `--flag=value`.
 *
 * @param argv Full argument list.
 * @param index Index of the flag being parsed.
 * @param inlineValue Value attached with `=`, when present.
 * @param flag Flag name used in error messages.
 * @returns The flag value and the index of its last consumed argument.
 * @throws Error when the flag has no value.
 */
function takeValue(
  argv: string[],
  index: number,
  inlineValue: string | undefined,
  flag: string,
): [string, number] {
  if (inlineValue !== undefined) {
    if (inlineValue.length === 0) throw new Error(`${flag} requires a value`);
    return [inlineValue, index];
  }
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("-")) {
    throw new Error(`${flag} requires a value`);
  }
  return [value, index + 1];
}

/**
 * Parse CLI arguments for the preview, check, and capture commands.
 *
 * @param argv Arguments after the executable path.
 * @returns The parsed command-line options.
 * @throws Error with a user-facing message when an argument is invalid.
 */
export function parseCliArgs(argv: string[]): CliOptions {
  let help = false;
  const positional: string[] = [];
  const live: LiveArguments = {
    cwd: undefined,
    agentDir: undefined,
    model: undefined,
    noExtensions: false,
    noSkills: false,
    noContextFiles: false,
    used: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (arg === "-h" || arg === "--help") {
      help = true;
      continue;
    }
    if (arg === "--no-extensions") {
      live.noExtensions = true;
      live.used = true;
      continue;
    }
    if (arg === "--no-skills") {
      live.noSkills = true;
      live.used = true;
      continue;
    }
    if (arg === "--no-context-files") {
      live.noContextFiles = true;
      live.used = true;
      continue;
    }

    const equals = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const flag = equals === -1 ? arg : arg.slice(0, equals);
    const inlineValue = equals === -1 ? undefined : arg.slice(equals + 1);
    if (flag === "--cwd") {
      [live.cwd, index] = takeValue(argv, index, inlineValue, flag);
      live.used = true;
      continue;
    }
    if (flag === "--agent-dir") {
      [live.agentDir, index] = takeValue(argv, index, inlineValue, flag);
      live.used = true;
      continue;
    }
    if (flag === "--model") {
      [live.model, index] = takeValue(argv, index, inlineValue, flag);
      live.used = true;
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    positional.push(arg);
  }

  if (help) {
    return { help: true };
  }
  if (positional.length === 0) {
    throw new Error("Missing command. Expected: preview, check, or capture");
  }

  const command = positional[0];
  if (command === "preview") {
    if (live.used) throw new Error("preview does not accept live-session options");
    if (positional.length < 2)
      throw new Error("Missing snapshot path. Expected: preview <snapshot.json>");
    if (positional.length > 2) throw new Error(`Unexpected extra argument: ${positional[2] ?? ""}`);
    return { help: false, command, snapshotPath: resolve(positional[1] ?? "") };
  }

  if (command === "check") {
    if (positional.length > 2) throw new Error(`Unexpected extra argument: ${positional[2] ?? ""}`);
    const requested = positional[1] ?? "both";
    if (requested !== "extension" && requested !== "provider" && requested !== "both") {
      throw new Error(
        `Invalid layer selection "${requested}". Expected extension, provider, or both.`,
      );
    }
    return { help: false, command, live: liveOptions(live, requested) };
  }

  if (command === "capture") {
    if (positional.length < 2) {
      throw new Error("Missing snapshot path. Expected: capture <snapshot.json>");
    }
    if (positional.length > 2) throw new Error(`Unexpected extra argument: ${positional[2] ?? ""}`);
    return {
      help: false,
      command,
      snapshotPath: resolve(positional[1] ?? ""),
      live: liveOptions(live, "extension"),
    };
  }

  throw new Error(`Unknown command "${command ?? ""}". Expected: preview, check, or capture`);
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
 * Print preview, check, or capture output.
 *
 * @param options Parsed command-line options.
 * @throws Error when snapshot validation, prompt resolution, or capture fails.
 */
async function run(options: Exclude<CliOptions, { help: true }>): Promise<void> {
  if (options.command === "preview") {
    const raw = readFileSync(options.snapshotPath, "utf8");
    const snapshot = parsePromptSnapshot(JSON.parse(raw) as unknown);
    const resolution = await resolvePromptSpec(snapshot);
    process.stdout.write(ensureTrailingNewline(resolution.prompt ?? snapshot.basePrompt));
    if (resolution.error) {
      process.stderr.write(`Error: ${resolution.error.message}\n`);
      process.exitCode = 1;
    }
    return;
  }

  // The live session imports the Pi runtime. Keep it lazy so `preview` stays usable when the
  // peer dependency is not installed.
  const live = await import("./live-session.ts");
  if (options.command === "check") {
    const result = await live.readLivePrompts(options.live);
    process.stdout.write(live.formatSystemPrompts(options.live.selection, result));
    if (result.diagnostics.length > 0) {
      for (const diagnostic of result.diagnostics) {
        process.stderr.write(`Error: ${diagnostic}\n`);
      }
      process.exitCode = 1;
    }
    return;
  }

  const snapshot = await live.captureLiveSnapshot(options.live);
  mkdirSync(dirname(options.snapshotPath), { recursive: true });
  writeFileSync(options.snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
}

/** Parse arguments, run the selected command, and report user-facing errors on stderr. */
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
    await run(options);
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
