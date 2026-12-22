/** Internal handoff for the CLI's live snapshot capture. */
import { writeFileSync } from "node:fs";

import type { PromptSnapshot } from "./prompt-snapshot.ts";

/**
 * Environment variable naming a file where the extension writes the snapshot it builds before
 * resolving its session prompt. The capture CLI sets it only for its in-memory Pi session.
 */
export const CAPTURE_PATH_ENV = "PI_PROGRAMMATIC_PROMPT_CAPTURE_PATH";

/**
 * Write the runtime snapshot to the capture file when the CLI requested one. Writes the raw
 * snapshot before spec resolution so capture still succeeds when the spec is missing or broken.
 *
 * @param snapshot Frozen snapshot built by the extension from the current prompt event.
 */
export function writeCapturedSnapshot(snapshot: PromptSnapshot): void {
  const capturePath = process.env[CAPTURE_PATH_ENV];
  if (capturePath === undefined || capturePath.length === 0) return;
  writeFileSync(capturePath, JSON.stringify(snapshot), "utf8");
}
