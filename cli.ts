#!/usr/bin/env bun
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createPromptSession, parsePromptSnapshot } from "./prompt-session.ts";

const USAGE = `Usage: programmatic-prompt preview <snapshot.json>

Runs the prompt spec at <snapshot.agentDir>/programmatic-prompt.ts against a
saved snapshot fixture and prints the resolved prompt.

Options:
  -h, --help   Show this help`;

export interface CliOptions {
  snapshotPath: string;
  help: boolean;
}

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

function ensureTrailingNewline(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}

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
    const specPath = join(snapshot.agentDir, "programmatic-prompt.ts");
    const session = createPromptSession({ specPath });
    const resolution = await session.resolve(snapshot);

    process.stdout.write(ensureTrailingNewline(resolution.prompt));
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

const isEntrypoint =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) ===
    resolve(dirname(fileURLToPath(import.meta.url)), "cli.ts");

if (isEntrypoint) {
  await main();
}
