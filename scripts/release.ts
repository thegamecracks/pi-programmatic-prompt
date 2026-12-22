/**
 * Cuts a release by syncing package versions, changelog, docs, commit, and tag.
 *
 * Usage: bun scripts/release.ts <version-or-bump-keyword>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root derived from this script's location. */
const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Published package name referenced in installation docs. */
const PACKAGE_NAME = "@thegamecracks/pi-programmatic-prompt";
/** Path to package.json. */
const PACKAGE_JSON_PATH = join(REPO_DIR, "package.json");
/** Path to the project changelog. */
const CHANGELOG_PATH = join(REPO_DIR, "CHANGELOG.md");
/** Version specifiers that uv treats as bump keywords instead of literal versions. */
const BUMP_KEYWORDS = new Set([
  "major",
  "minor",
  "patch",
  "stable",
  "alpha",
  "beta",
  "rc",
  "post",
  "dev",
]);

/**
 * Run a command in the repository root.
 *
 * @param command Executable and arguments to run.
 * @param capture Whether to capture stdout instead of inheriting it.
 * @returns Trimmed stdout when captured, otherwise an empty string.
 * @throws When the command exits with a non-zero status.
 */
function run(command: string[], capture = false): string {
  const result = Bun.spawnSync({
    cmd: command,
    cwd: REPO_DIR,
    stdout: capture ? "pipe" : "inherit",
    stderr: "inherit",
  });
  if (result.exitCode !== 0) {
    throw new Error(`Command failed with exit code ${result.exitCode}: ${command.join(" ")}`);
  }
  return capture ? (result.stdout?.toString().trim() ?? "") : "";
}

/**
 * Read the current version from package.json.
 *
 * @returns The version string.
 * @throws When package.json has no string version field.
 */
function readPackageVersion(): string {
  const raw = JSON.parse(readFileSync(PACKAGE_JSON_PATH, "utf8")) as Record<string, unknown>;
  const version = raw["version"];
  if (typeof version !== "string") {
    throw new Error("package.json is missing a string version field.");
  }
  return version;
}

/**
 * Escape a string for literal use inside a regular expression.
 *
 * @param value Raw string to escape.
 * @returns The escaped string.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Ensure the working tree has no uncommitted changes.
 *
 * @throws When git reports a dirty working tree.
 */
function ensureCleanWorktree(): void {
  if (run(["git", "status", "--porcelain"], true) !== "") {
    throw new Error("Working tree is not clean. Commit or stash changes first.");
  }
}

/**
 * Ensure a git tag does not already exist.
 *
 * @param tag Tag name to check.
 * @throws When the tag already exists.
 */
function ensureTagMissing(tag: string): void {
  const result = Bun.spawnSync({
    cmd: ["git", "rev-parse", "--quiet", "--verify", `refs/tags/${tag}`],
    cwd: REPO_DIR,
    stdout: "ignore",
    stderr: "ignore",
  });
  if (result.exitCode === 0) {
    throw new Error(`Tag ${tag} already exists.`);
  }
}

/**
 * Ensure the changelog has no heading for the given version.
 *
 * @param content Current changelog text.
 * @param version Version to look for.
 * @throws When a matching changelog heading already exists.
 */
function ensureChangelogLacksVersion(content: string, version: string): void {
  const heading = new RegExp(`^## \\[${escapeRegExp(version)}\\]`, "m");
  if (heading.test(content)) {
    throw new Error(`CHANGELOG.md already has a heading for ${version}.`);
  }
}

/**
 * Insert a release heading into the changelog, leaving Unreleased empty.
 *
 * @param version Version being released.
 * @throws When the changelog already contains the version heading.
 */
function addChangelogHeading(version: string): void {
  const content = readFileSync(CHANGELOG_PATH, "utf8");
  ensureChangelogLacksVersion(content, version);

  const date = new Date().toISOString().slice(0, 10);
  const heading = `## [${version}] - ${date}`;

  const unreleased = /^## \[Unreleased\][ \t]*\r?\n/m.exec(content);
  let nextContent: string;
  if (unreleased !== null) {
    const before = content.slice(0, unreleased.index + unreleased[0].length);
    const after = content.slice(unreleased.index + unreleased[0].length).replace(/^\r?\n/, "");
    nextContent = `${before}\n${heading}\n\n${after}`;
  } else {
    const firstRelease = /^## \[/m.exec(content);
    if (firstRelease !== null) {
      nextContent =
        content.slice(0, firstRelease.index) + `${heading}\n\n` + content.slice(firstRelease.index);
    } else {
      const base = content.endsWith("\n") ? content : `${content}\n`;
      nextContent = `${base}\n${heading}\n`;
    }
  }

  writeFileSync(CHANGELOG_PATH, nextContent, "utf8");
}

/**
 * Replace pinned package version references across tracked files.
 *
 * @param previous Previous version string.
 * @param current New version string.
 * @throws When git grep fails unexpectedly.
 */
function updateDocumentationVersions(previous: string, current: string): void {
  if (previous === current) return;

  const needle = `${PACKAGE_NAME}@${previous}`;
  const replacement = `${PACKAGE_NAME}@${current}`;
  const result = Bun.spawnSync({
    cmd: ["git", "grep", "-l", "-F", "--", needle],
    cwd: REPO_DIR,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0 && result.exitCode !== 1) {
    throw new Error(`git grep failed: ${result.stderr.toString().trim()}`);
  }
  if (result.exitCode === 1) return;

  const files = result.stdout
    .toString()
    .split(/\r?\n/)
    .filter((file) => file !== "");
  for (const file of files) {
    const path = join(REPO_DIR, file);
    const content = readFileSync(path, "utf8");
    writeFileSync(path, content.replaceAll(needle, replacement), "utf8");
  }
}

/**
 * Cut a release for the requested version or bump keyword.
 *
 * @throws When validation or any release step fails.
 */
function main(): void {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error("Usage: bun scripts/release.ts <version-or-bump-keyword>");
  }
  const specifier = args[0];
  if (specifier === undefined) {
    throw new Error("Usage: bun scripts/release.ts <version-or-bump-keyword>");
  }

  ensureCleanWorktree();

  const previous = readPackageVersion();
  const uvCurrent = run(["uv", "version", "--short", "--no-sync"], true);
  if (uvCurrent !== previous) {
    throw new Error(
      `Version mismatch: package.json has ${previous}, but pyproject.toml has ${uvCurrent}.`,
    );
  }

  const bumpArgs = BUMP_KEYWORDS.has(specifier) ? ["--bump", specifier] : [specifier];
  const current = run(["uv", "version", "--dry-run", "--short", "--no-sync", ...bumpArgs], true);
  if (current === "") {
    throw new Error("Unable to resolve the target version with uv.");
  }

  const tag = `v${current}`;
  ensureTagMissing(tag);
  const changelog = readFileSync(CHANGELOG_PATH, "utf8");
  ensureChangelogLacksVersion(changelog, current);

  run(["uv", "version", ...bumpArgs, "--no-sync"]);
  run(["bun", "pm", "version", current, "--no-git-tag-version"]);
  updateDocumentationVersions(previous, current);
  addChangelogHeading(current);

  run(["git", "add", "--all"]);
  run(["git", "commit", "-m", `chore(release): ${tag}`]);
  run(["git", "tag", tag]);

  run(["git", "show", "HEAD"]);

  const branch = run(["git", "branch", "--show-current"], true);
  const ref = branch === "" ? "HEAD" : branch;
  console.log(`\nCommitted and tagged ${tag}.`);
  console.log(`Push with: git push origin ${ref} ${tag}`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`error: ${message}`);
  process.exit(1);
}
