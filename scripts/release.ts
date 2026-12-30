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
/** Allowed npm semver versions, including restricted prerelease suffixes. */
const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/;
/** Version specifiers treated as bump keywords instead of literal versions. */
const BUMP_KEYWORDS = new Set(["major", "minor", "patch"]);
/** Matches the Unreleased comparison link in the changelog footer. */
const UNRELEASED_LINK_PATTERN =
  /^\[Unreleased\]:[ \t]*(?:\r?\n[ \t]*)?([^\s]+)\/compare\/([^\s]+)\.\.\.HEAD$/m;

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
 * Ensure a version is a supported npm semver string.
 *
 * @param version Version string to validate.
 * @throws When the version is not strict semver or uses an unsupported prerelease.
 */
function validateVersion(version: string): void {
  if (!SEMVER_PATTERN.test(version)) {
    throw new Error(
      `Unsupported version "${version}". Use X.Y.Z or X.Y.Z-alpha.N, -beta.N, or -rc.N.`,
    );
  }
}

/**
 * Convert an npm semver version into its PEP 440 equivalent.
 *
 * @param version Supported npm semver version.
 * @returns PEP 440 version string used by pyproject.toml and uv.lock.
 * @throws When the version is not supported.
 */
function toPep440Version(version: string): string {
  validateVersion(version);

  const match = /^(\d+\.\d+\.\d+)-(alpha|beta|rc)\.(\d+)$/.exec(version);
  if (match === null) return version;

  const base = match[1];
  const label = match[2];
  const number = match[3];
  if (base === undefined || label === undefined || number === undefined) {
    throw new Error(`Unable to convert version "${version}" to PEP 440.`);
  }

  const prefix = label === "alpha" ? "a" : label === "beta" ? "b" : "rc";
  return `${base}${prefix}${number}`;
}

/**
 * Resolve a bump keyword or explicit version into the target version.
 *
 * @param specifier Explicit version or major/minor/patch bump keyword.
 * @returns The resolved target version.
 * @throws When the specifier is invalid or cannot be resolved.
 */
function resolveTargetVersion(specifier: string): string {
  if (!BUMP_KEYWORDS.has(specifier)) {
    validateVersion(specifier);
    return specifier;
  }

  const output = run(["bun", "pm", "version", specifier, "--dry-run"], true);
  const resolved = output.startsWith("v") ? output.slice(1) : output;
  if (resolved === "") {
    throw new Error(`Unable to resolve the target version for "${specifier}".`);
  }
  validateVersion(resolved);
  return resolved;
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
 * Escape a string for literal use inside a regular expression.
 *
 * @param value Raw string to escape.
 * @returns The escaped string.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Format a Markdown reference definition the way the Markdown formatter wraps it.
 *
 * @param label Reference label including square brackets.
 * @param url Reference target URL.
 * @returns Formatted reference definition line(s).
 */
function formatReference(label: string, url: string): string {
  const line = `${label}: ${url}`;
  return line.length <= 80 ? line : `${label}:\n  ${url}`;
}

/**
 * Move Unreleased entries under a dated release heading and update comparison links.
 *
 * @param content Current changelog text.
 * @param version Version being released.
 * @param previous Previously released version.
 * @returns Updated changelog text.
 * @throws When the changelog is missing required sections, has no unreleased entries, already
 *   contains the version, or has invalid comparison links.
 */
function formatChangelog(content: string, version: string, previous: string): string {
  ensureChangelogLacksVersion(content, version);

  const unreleasedHeading = /^## \[Unreleased\][ \t]*\r?\n/m.exec(content);
  if (unreleasedHeading === null) {
    throw new Error("CHANGELOG.md has no [Unreleased] section.");
  }

  const headingEnd = unreleasedHeading.index + unreleasedHeading[0].length;
  const remainder = content.slice(headingEnd);
  const nextHeading = /^## \[/m.exec(remainder);
  const unreleasedBody = nextHeading === null ? remainder : remainder.slice(0, nextHeading.index);
  if (unreleasedBody.trim() === "") {
    throw new Error("CHANGELOG.md has no changes under [Unreleased]. Add a changelog line first.");
  }

  const linkMatch = UNRELEASED_LINK_PATTERN.exec(content);
  if (linkMatch === null) {
    throw new Error("CHANGELOG.md has no [Unreleased] comparison link.");
  }

  const baseUrl = linkMatch[1];
  const previousTag = linkMatch[2];
  if (baseUrl === undefined || previousTag === undefined) {
    throw new Error("CHANGELOG.md has an invalid [Unreleased] comparison link.");
  }

  const expectedPreviousTag = `v${previous}`;
  if (previousTag !== expectedPreviousTag) {
    throw new Error(
      `CHANGELOG.md [Unreleased] link compares from ${previousTag}, expected ${expectedPreviousTag}.`,
    );
  }

  const date = new Date().toISOString().slice(0, 10);
  const releaseHeading = `## [${version}] - ${date}`;
  const afterHeading = remainder.replace(/^\r?\n/, "");
  const withReleaseHeading = `${content.slice(0, headingEnd)}\n${releaseHeading}\n\n${afterHeading}`;

  const links = [
    formatReference("[Unreleased]", `${baseUrl}/compare/v${version}...HEAD`),
    formatReference(`[${version}]`, `${baseUrl}/compare/${previousTag}...v${version}`),
  ].join("\n");

  return withReleaseHeading.replace(UNRELEASED_LINK_PATTERN, () => links);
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
  validateVersion(previous);
  const expectedPep440 = toPep440Version(previous);
  const uvCurrent = run(["uv", "version", "--short", "--no-sync"], true);
  if (uvCurrent !== expectedPep440) {
    throw new Error(
      `Version mismatch: package.json has ${previous} (${expectedPep440} in PEP 440), ` +
        `but pyproject.toml has ${uvCurrent}.`,
    );
  }

  const current = resolveTargetVersion(specifier);
  const tag = `v${current}`;
  ensureTagMissing(tag);
  const changelog = readFileSync(CHANGELOG_PATH, "utf8");
  const nextChangelog = formatChangelog(changelog, current, previous);

  run(["uv", "version", toPep440Version(current), "--no-sync"]);
  run(["bun", "pm", "version", current, "--no-git-tag-version"]);
  updateDocumentationVersions(previous, current);
  writeFileSync(CHANGELOG_PATH, nextChangelog, "utf8");

  run(["git", "add", "--all"]);
  run(["git", "commit", "-m", `build: bump version to ${tag}`]);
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
