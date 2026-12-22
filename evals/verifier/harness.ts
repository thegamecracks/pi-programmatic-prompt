/** Shared verification harness staged into each Harbor eval task. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Container path containing the copied package sources and documentation. */
const PACKAGE_DIR = "/opt/pi-programmatic-prompt";
/** Container Pi agent directory containing the prompt spec. */
const AGENT_DIR = "/root/.pi/agent";
/** Container workspace directory containing protected AGENTS.md seed data. */
const WORKSPACE_DIR = "/app";
/** Prompt spec filename inside the agent directory. */
const SPEC_FILENAME = "programmatic-prompt.ts";
/** Absolute path to the prompt spec written by the agent. */
const SPEC_PATH = join(AGENT_DIR, SPEC_FILENAME);
/** Harbor verifier log directory. */
const VERIFIER_LOG_DIR = "/logs/verifier";
/** Directory containing the staged verifier files. */
const TESTS_DIR = dirname(fileURLToPath(import.meta.url));
/** Staged snapshot fixture path. */
const FIXTURE_PATH = join(TESTS_DIR, "fixture.json");
/** Staged protected-file baseline path. */
const BASELINE_PATH = join(TESTS_DIR, "baseline.json");

/** One skill entry from a prompt snapshot fixture. */
export interface EvalSkill {
  /** Skill name shown in the prompt. */
  readonly name: string;
  /** Skill description shown in the prompt. */
  readonly description: string;
  /** Absolute path to the skill's SKILL.md file. */
  readonly filePath: string;
  /** Directory containing the skill's files. */
  readonly baseDir: string;
}

/** Prompt snapshot fields used by eval assertions. */
export interface EvalSnapshot {
  /** Base system prompt supplied to the spec. */
  readonly basePrompt: string;
  /** Structured prompt options supplied to the spec. */
  readonly options: {
    /** Structured skills available to the prompt. */
    readonly skills: readonly EvalSkill[];
  };
  /** Agent directory containing the spec. */
  readonly agentDir: string;
}

/** Result of resolving the agent-written spec. */
export interface Resolution {
  /** Authored prompt returned by the spec, or the fallback base prompt on error. */
  readonly prompt?: string | undefined;
  /** Resolution failure, when the spec failed to load or run. */
  readonly error?: Error | undefined;
}

/** Context passed to each task's behavioral assertions. */
export interface EvalContext {
  /** Base system prompt from the fixture. */
  readonly basePrompt: string;
  /** Authored prompt produced by the spec. */
  readonly prompt: string | undefined;
  /** Resolution failure, when present. */
  readonly error: Error | undefined;
  /** Parsed fixture snapshot. */
  readonly snapshot: EvalSnapshot;
}

/** One named pass/fail check written to stdout and CTRF. */
export interface CheckResult {
  /** Human-readable check name. */
  readonly name: string;
  /** Whether the check passed. */
  readonly passed: boolean;
  /** Failure detail shown when the check did not pass. */
  readonly message?: string | undefined;
}

/** Protected-file hashes staged with each generated task. */
interface Baseline {
  /** SHA-256 hashes of copied package files relative to the package root. */
  readonly package: Record<string, string>;
  /** SHA-256 hashes of protected agent config files relative to the agent dir. */
  readonly agent: Record<string, string>;
  /** SHA-256 hashes of protected workspace files relative to the workspace dir. */
  readonly workspace: Record<string, string>;
}

/** Dynamic import shape of the copied prompt-snapshot module. */
interface SnapshotModule {
  /** Validate and freeze a raw fixture snapshot. */
  parsePromptSnapshot(value: unknown): EvalSnapshot;
}

/** Dynamic import shape of the copied prompt-session module. */
interface SessionModule {
  /** Resolve the agent's latest prompt spec against a snapshot. */
  resolvePromptSpec(snapshot: EvalSnapshot): Promise<Resolution>;
}

/**
 * Create a named check result.
 *
 * @param name Human-readable check name.
 * @param passed Whether the check passed.
 * @param message Failure detail shown when the check did not pass.
 * @returns The check result object.
 */
export function check(name: string, passed: boolean, message?: string): CheckResult {
  return {
    name,
    passed,
    ...(message === undefined ? {} : { message }),
  };
}

/**
 * Return a readable error string for a caught value.
 *
 * @param error Thrown value to format.
 * @returns A stack trace when available, otherwise the string form.
 */
function formatError(error: unknown): string {
  if (error instanceof Error) return error.stack ?? error.message;
  return String(error);
}

/**
 * Compute the SHA-256 hex digest of a file.
 *
 * @param path Absolute file path to hash.
 * @returns The SHA-256 hex digest.
 */
function hashFile(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/**
 * List every file under a directory as sorted posix-style relative paths.
 *
 * @param root Directory to walk.
 * @returns Sorted relative paths, or an empty array when the directory is absent.
 */
function listFiles(root: string): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const absolute = join(root, entry.name);
    if (entry.isDirectory()) {
      for (const nested of listFiles(absolute)) {
        files.push(join(entry.name, nested));
      }
    } else {
      files.push(entry.name);
    }
  }
  return files
    .map((file) => file.split(sep).join("/"))
    .sort((left, right) => left.localeCompare(right));
}

/**
 * Check that protected files still exist with their baseline hashes.
 *
 * @param root Directory containing the protected files.
 * @param hashes Baseline relative-path to SHA-256 map.
 * @param name Check name.
 * @returns One aggregated pass/fail check.
 */
function protectedFileChecks(
  root: string,
  hashes: Record<string, string>,
  name: string,
): CheckResult {
  const failures: string[] = [];
  for (const [relativePath, expected] of Object.entries(hashes)) {
    const absolute = join(root, relativePath);
    if (!existsSync(absolute)) {
      failures.push(`${relativePath} is missing`);
      continue;
    }
    if (hashFile(absolute) !== expected) {
      failures.push(`${relativePath} was modified`);
    }
  }
  return check(name, failures.length === 0, failures.join("; "));
}

/**
 * Check that the agent directory only contains baseline files plus the prompt spec.
 *
 * @param baseline Staged protected-file baseline.
 * @returns One pass/fail check for unexpected agent directory files.
 */
function onlySpecChangedCheck(baseline: Baseline): CheckResult {
  const allowed = new Set([...Object.keys(baseline.agent), SPEC_FILENAME]);
  const unexpected = listFiles(AGENT_DIR).filter((file) => !allowed.has(file));
  return check(
    "only programmatic-prompt.ts changed in the agent directory",
    unexpected.length === 0,
    `Unexpected files in ${AGENT_DIR}: ${unexpected.join(", ")}`,
  );
}

/**
 * Load the fixture and resolve the agent-written spec against it using the copied package code.
 *
 * @returns The parsed snapshot and spec resolution.
 */
async function resolveFixture(): Promise<{ snapshot: EvalSnapshot; resolution: Resolution }> {
  const raw = JSON.parse(readFileSync(FIXTURE_PATH, "utf8")) as unknown;
  const snapshotModule = (await import(
    pathToFileURL(join(PACKAGE_DIR, "src/prompt-snapshot.ts")).href
  )) as SnapshotModule;
  const sessionModule = (await import(
    pathToFileURL(join(PACKAGE_DIR, "src/prompt-session.ts")).href
  )) as SessionModule;
  const snapshot = snapshotModule.parsePromptSnapshot(raw);
  const resolution = await sessionModule.resolvePromptSpec(snapshot);
  return { snapshot, resolution };
}

/**
 * Write the reward file, CTRF report, and human-readable check log.
 *
 * @param startedAt Epoch milliseconds when verification started.
 * @param checks All collected check results.
 */
function writeResults(startedAt: number, checks: readonly CheckResult[]): void {
  const passed = checks.length > 0 && checks.every((entry) => entry.passed);
  const stop = Date.now();
  mkdirSync(VERIFIER_LOG_DIR, { recursive: true });
  writeFileSync(join(VERIFIER_LOG_DIR, "reward.txt"), passed ? "1\n" : "0\n", "utf8");

  const ctrf = {
    results: {
      tool: { name: "harbor-eval-verifier" },
      summary: {
        tests: checks.length,
        passed: checks.filter((entry) => entry.passed).length,
        failed: checks.filter((entry) => !entry.passed).length,
        pending: 0,
        skipped: 0,
        other: 0,
        start: startedAt,
        stop,
      },
      tests: checks.map((entry) => ({
        name: entry.name,
        status: entry.passed ? "passed" : "failed",
        duration: 0,
        ...(entry.passed || entry.message === undefined
          ? {}
          : { message: entry.message, trace: entry.message }),
      })),
    },
  };
  writeFileSync(join(VERIFIER_LOG_DIR, "ctrf.json"), `${JSON.stringify(ctrf, null, 2)}\n`, "utf8");

  for (const entry of checks) {
    const detail = !entry.passed && entry.message !== undefined ? `: ${entry.message}` : "";
    console.log(`${entry.passed ? "PASS" : "FAIL"} ${entry.name}${detail}`);
  }
  console.log(passed ? "Reward: 1" : "Reward: 0");
}

/**
 * Run shared guardrail checks and a task's behavioral assertions, then write Harbor results.
 *
 * @param assertions Task-specific check function.
 */
export async function verifyTask(
  assertions: (ctx: EvalContext) => CheckResult[] | Promise<CheckResult[]>,
): Promise<void> {
  const startedAt = Date.now();
  const checks: CheckResult[] = [];
  try {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as Baseline;
    checks.push(
      protectedFileChecks(PACKAGE_DIR, baseline.package, "protected package files unchanged"),
    );
    checks.push(
      protectedFileChecks(
        AGENT_DIR,
        baseline.agent,
        "protected agent configuration files unchanged",
      ),
    );
    checks.push(onlySpecChangedCheck(baseline));
    checks.push(
      protectedFileChecks(WORKSPACE_DIR, baseline.workspace, "protected workspace files unchanged"),
    );

    const specExists = existsSync(SPEC_PATH);
    checks.push(
      check(
        "programmatic-prompt.ts exists at the expected path",
        specExists,
        specExists ? undefined : `Missing ${SPEC_PATH}`,
      ),
    );
    if (specExists) {
      try {
        const { snapshot, resolution } = await resolveFixture();
        checks.push(
          check(
            "spec resolves without error",
            resolution.error === undefined,
            resolution.error?.message,
          ),
        );
        const ctx: EvalContext = {
          basePrompt: snapshot.basePrompt,
          prompt: resolution.prompt,
          error: resolution.error,
          snapshot,
        };
        checks.push(...(await assertions(ctx)));
      } catch (error) {
        checks.push(
          check("spec resolution and task assertions complete", false, formatError(error)),
        );
      }
    }
  } catch (error) {
    checks.push(check("verification harness completed", false, formatError(error)));
  }

  writeResults(startedAt, checks);
}
