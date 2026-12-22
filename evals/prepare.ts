/** Stages runnable Harbor eval tasks from committed eval inputs and the working-tree package. */
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { buildPromptKickoff, packageDocsRoot } from "../src/build-prompt.ts";

/** Repository root derived from this script's location. */
const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Committed eval directory. */
const EVALS_DIR = dirname(fileURLToPath(import.meta.url));
/** Gitignored directory receiving staged runnable Harbor tasks. */
const GENERATED_DIR = join(EVALS_DIR, ".generated");
/** Committed task input directories. */
const TASKS_DIR = join(EVALS_DIR, "tasks");
/** Committed snapshot fixture directory. */
const FIXTURES_DIR = join(EVALS_DIR, "fixtures");
/** Committed Dockerfile, test runner, verifier wrapper, and seed templates. */
const TEMPLATES_DIR = join(EVALS_DIR, "templates");
/** Committed shared verifier harness. */
const VERIFIER_DIR = join(EVALS_DIR, "verifier");
/** Container path for the copied package working tree. */
const PACKAGE_DIR = "/opt/pi-programmatic-prompt";
/** Container Pi agent directory containing the prompt spec. */
const AGENT_DIR = "/root/.pi/agent";
/** Package entries copied into the container image. */
const PACKAGE_ENTRIES = [
  "src",
  "docs",
  "README.md",
  "GLOSSARY.md",
  "package.json",
  "bun.lock",
] as const;

/** Committed per-task input metadata. */
interface TaskInput {
  /** Short description written to task.toml. */
  readonly description: string;
  /** User request rendered into the kickoff instruction. */
  readonly request: string;
  /** Fixture filename under evals/fixtures. */
  readonly fixture: string;
}

/** Protected-file hashes staged with a generated task. */
interface Baseline {
  /** SHA-256 hashes of copied package files relative to the package root. */
  readonly package: Record<string, string>;
  /** SHA-256 hashes of protected agent config files relative to the agent dir. */
  readonly agent: Record<string, string>;
  /** SHA-256 hashes of protected workspace files relative to the workspace dir. */
  readonly workspace: Record<string, string>;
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
 * Hash every file under a root directory keyed by relative path.
 *
 * @param root Directory to hash.
 * @returns Mapping of relative path to SHA-256 hex digest.
 */
function hashTree(root: string): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const relativePath of listFiles(root)) {
    hashes[relativePath] = hashFile(join(root, relativePath));
  }
  return hashes;
}

/**
 * Copy a file or directory while skipping build artifacts.
 *
 * @param source Source path in the repository or templates.
 * @param destination Destination path.
 */
function copyFiltered(source: string, destination: string): void {
  cpSync(source, destination, {
    recursive: true,
    filter: (sourcePath) => {
      const segments = sourcePath.split(sep);
      return !segments.includes("_build") && !segments.includes("node_modules");
    },
  });
}

/**
 * Copy the working-tree package files allowed in the eval environment.
 *
 * @param destination Package root inside the generated environment directory.
 */
function copyPackage(destination: string): void {
  mkdirSync(destination, { recursive: true });
  for (const entry of PACKAGE_ENTRIES) {
    copyFiltered(join(REPO_DIR, entry), join(destination, entry));
  }
}

/**
 * Encode a string as a TOML basic string.
 *
 * @param value String value to encode.
 * @returns Quoted, escaped TOML string.
 */
function tomlString(value: string): string {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new Error("Unable to encode TOML string.");
  return encoded;
}

/**
 * Read committed task metadata.
 *
 * @param taskDir Task input directory.
 * @returns Parsed task metadata.
 */
function readTaskInput(taskDir: string): TaskInput {
  const raw = JSON.parse(readFileSync(join(taskDir, "task.json"), "utf8")) as Record<
    string,
    unknown
  >;
  const description = raw["description"];
  const request = raw["request"];
  const fixture = raw["fixture"];
  if (
    typeof description !== "string" ||
    typeof request !== "string" ||
    typeof fixture !== "string"
  ) {
    throw new Error(`Invalid task.json in ${taskDir}.`);
  }
  return { description, request, fixture };
}

/**
 * Stage one task input directory into a runnable Harbor task directory.
 *
 * @param slug Task directory name.
 * @returns Path to the staged task directory.
 */
function stageTask(slug: string): string {
  const taskDir = join(TASKS_DIR, slug);
  const input = readTaskInput(taskDir);
  const outDir = join(GENERATED_DIR, slug);
  const environmentDir = join(outDir, "environment");
  const agentSeedDir = join(environmentDir, "agent");
  const workspaceSeedDir = join(environmentDir, "workspace");
  const packageSeedDir = join(environmentDir, "package");
  const testsDir = join(outDir, "tests");

  mkdirSync(agentSeedDir, { recursive: true });
  mkdirSync(workspaceSeedDir, { recursive: true });
  mkdirSync(testsDir, { recursive: true });

  const kickoff = buildPromptKickoff({
    docsRoot: packageDocsRoot,
    agentDir: AGENT_DIR,
    request: input.request,
  });
  if (kickoff.kickoff === undefined) {
    throw new Error(`Missing package docs for ${slug}: ${kickoff.missingDocs.join(", ")}`);
  }
  const containerDocsRoot = `${PACKAGE_DIR}/docs/`;
  const instruction = kickoff.kickoff.replaceAll(packageDocsRoot, containerDocsRoot);
  writeFileSync(join(outDir, "instruction.md"), `${instruction}\n`, "utf8");

  const taskToml = `schema_version = "1.4"
artifacts = []

[task]
name = "pi-programmatic-prompt/${slug}"
version = "1.0.0"
description = ${tomlString(input.description)}
authors = []
keywords = ["pi-programmatic-prompt", "prompt-eval"]

[metadata]
category = "prompt-evaluation"
difficulty = "medium"

[verifier]
timeout_sec = 300.0
environment_mode = "shared"

[verifier.env]

[agent]
timeout_sec = 900.0

[environment]
network_mode = "public"
build_timeout_sec = 900.0
os = "linux"
mcp_servers = []

[environment.env]
PI_CODING_AGENT_DIR = "/root/.pi/agent"

[solution.env]
`;
  writeFileSync(join(outDir, "task.toml"), taskToml, "utf8");

  cpSync(join(TEMPLATES_DIR, "Dockerfile"), join(environmentDir, "Dockerfile"));
  copyPackage(packageSeedDir);
  cpSync(join(TEMPLATES_DIR, "seed", "agent"), agentSeedDir, { recursive: true });
  cpSync(join(TEMPLATES_DIR, "seed", "workspace"), workspaceSeedDir, { recursive: true });
  const taskSeedSpec = join(taskDir, "seed", "programmatic-prompt.ts");
  if (existsSync(taskSeedSpec)) {
    cpSync(taskSeedSpec, join(agentSeedDir, "programmatic-prompt.ts"));
  }

  const baseline: Baseline = {
    package: hashTree(packageSeedDir),
    agent: hashTree(agentSeedDir),
    workspace: hashTree(workspaceSeedDir),
  };
  delete baseline.agent["programmatic-prompt.ts"];
  writeFileSync(join(testsDir, "baseline.json"), `${JSON.stringify(baseline, null, 2)}\n`, "utf8");

  cpSync(join(VERIFIER_DIR, "harness.ts"), join(testsDir, "harness.ts"));
  const assertionsSource = join(taskDir, "assertions.ts");
  const assertions = readFileSync(assertionsSource, "utf8").replaceAll(
    'from "../../verifier/harness.ts"',
    'from "./harness.ts"',
  );
  writeFileSync(join(testsDir, "assertions.ts"), assertions, "utf8");
  writeFileSync(
    join(testsDir, "verify.ts"),
    'import assertions from "./assertions.ts";\nimport { verifyTask } from "./harness.ts";\n\nawait verifyTask(assertions);\n',
    "utf8",
  );
  cpSync(join(FIXTURES_DIR, input.fixture), join(testsDir, "fixture.json"));
  cpSync(join(TEMPLATES_DIR, "test.sh"), join(testsDir, "test.sh"));
  chmodSync(join(testsDir, "test.sh"), 0o755);

  const solutionSource = join(taskDir, "solution");
  if (existsSync(solutionSource)) {
    cpSync(solutionSource, join(outDir, "solution"), { recursive: true });
    chmodSync(join(outDir, "solution", "solve.sh"), 0o755);
  }

  return outDir;
}

const slugs = readdirSync(TASKS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort((left, right) => left.localeCompare(right));

rmSync(GENERATED_DIR, { recursive: true, force: true });
mkdirSync(GENERATED_DIR, { recursive: true });
for (const slug of slugs) {
  const outDir = stageTask(slug);
  console.log(`Prepared ${slug}: ${outDir}`);
}
