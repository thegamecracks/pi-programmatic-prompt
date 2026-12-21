import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = join(REPO_DIR, "src", "cli.ts");
const EXAMPLE_SNAPSHOT_PATH = join(REPO_DIR, "examples", "snapshot.json");
const tempRoots: string[] = [];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
});

interface SnapshotFixture {
  basePrompt: string;
  agentDir: string;
  options: {
    selectedTools: string[];
    hiddenTools: string[];
    toolSnippets: Record<string, string>;
    toolGuidelines: Record<string, string[]>;
    promptGuidelines: string[];
    appendSystemPrompt: string;
    sections: Record<string, string>;
    cwd: string;
    contextFiles: Array<{ path: string; content: string }>;
    skills: never[];
  };
}

function makeFixture(specSource?: string): {
  snapshotPath: string;
  snapshot: SnapshotFixture;
} {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-cli-"));
  tempRoots.push(root);
  if (specSource !== undefined) {
    writeFileSync(join(root, "programmatic-prompt.ts"), specSource);
  }
  const snapshot: SnapshotFixture = {
    basePrompt: "BASE PROMPT",
    agentDir: root,
    options: {
      selectedTools: ["read"],
      hiddenTools: [],
      toolSnippets: { read: "Read a file." },
      toolGuidelines: { read: ["Use read."] },
      promptGuidelines: [],
      appendSystemPrompt: "",
      sections: {},
      cwd: "/tmp/project",
      contextFiles: [],
      skills: [],
    },
  };
  const snapshotPath = join(root, "snapshot.json");
  writeFileSync(snapshotPath, JSON.stringify(snapshot));
  return { snapshotPath, snapshot };
}

function runCli(args: string[]) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: "utf8",
    env: { ...process.env, PI_OFFLINE: "1" },
  });
}

describe("preview CLI", () => {
  test("prints the authored prompt for a snapshot fixture", () => {
    const fixture = makeFixture(
      `export default (snapshot) => \`\${snapshot.basePrompt}|cwd=\${snapshot.options.cwd}\`;`,
    );

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "BASE PROMPT|cwd=/tmp/project\n");
  });

  test("previews the shipped example fixture", () => {
    const result = runCli(["preview", EXAMPLE_SNAPSHOT_PATH]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /You are a coding assistant/);
    assert.match(result.stdout, /<addendum>/);
    assert.match(result.stdout, /- review: Review a pull request\./);
    assert.doesNotMatch(result.stdout, /Pi documentation is long and verbose/);
  });

  test("prints the base prompt when the spec is missing", () => {
    const fixture = makeFixture();

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "BASE PROMPT\n");
  });

  test("prints the fallback prompt and reports spec errors with a nonzero exit", () => {
    const fixture = makeFixture(`export default () => { throw new Error("boom"); };`);

    const result = runCli(["preview", fixture.snapshotPath]);

    assert.equal(result.status, 1);
    assert.equal(result.stdout, "BASE PROMPT\n");
    assert.match(result.stderr, /Error: .*boom/);
  });

  test("rejects malformed snapshots and invalid arguments", () => {
    const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-cli-bad-"));
    tempRoots.push(root);
    const badSnapshot = join(root, "snapshot.json");
    writeFileSync(badSnapshot, JSON.stringify({ basePrompt: "BASE" }));

    const malformed = runCli(["preview", badSnapshot]);
    assert.equal(malformed.status, 1);
    assert.equal(malformed.stdout, "");
    assert.match(malformed.stderr, /Invalid prompt snapshot/);

    const missingCommand = runCli([]);
    assert.equal(missingCommand.status, 1);
    assert.equal(missingCommand.stdout, "");
    assert.match(missingCommand.stderr, /Missing command/);
    assert.match(missingCommand.stderr, /Usage:/);

    const unknownOption = runCli(["preview", "--wat"]);
    assert.equal(unknownOption.status, 1);
    assert.match(unknownOption.stderr, /Unknown option: --wat/);
  });

  test("prints usage for help without a snapshot", () => {
    const result = runCli(["--help"]);

    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /Usage: programmatic-prompt preview/);
  });
});
