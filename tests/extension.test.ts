import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  type AgentSession,
  createAgentSession,
  DefaultResourceLoader,
  type ExtensionAPI,
  type ExtensionUIContext,
  ModelRuntime,
  resolveCliModel,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";

import extension from "../src/extension.ts";

const REPO_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSION_PATH = join(REPO_DIR, "src", "extension.ts");
const JITI_PATH = join(REPO_DIR, "node_modules", "jiti", "lib", "jiti.mjs");
const MODEL = "openai/gpt-6.2-sol";
const ENV_AGENT_DIR = "PI_CODING_AGENT_DIR";
const tempRoots: string[] = [];
const originalAgentDir = process.env[ENV_AGENT_DIR];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
  if (originalAgentDir === undefined) {
    delete process.env[ENV_AGENT_DIR];
  } else {
    process.env[ENV_AGENT_DIR] = originalAgentDir;
  }
});

interface Notification {
  message: string;
  type: "info" | "warning" | "error" | undefined;
}

interface Harness {
  agentDir: string;
  cwd: string;
  session: AgentSession;
  notifications: Notification[];
  selections: Array<string | undefined>;
  prompts: string[];
  specPath: string;
  sendPrompt(text: string): Promise<string>;
  runCommand(text: string): Promise<void>;
  dispose(): void;
}

interface Fixture {
  agentDir: string;
  cwd: string;
  specPath: string;
}

function makeFixture(
  specSource?: string,
  options: { transformed?: boolean; activateBuildTool?: boolean } = {},
): Fixture {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-extension-"));
  tempRoots.push(root);
  const agentDir = join(root, "agent");
  const cwd = join(root, "project");
  mkdirSync(join(agentDir, "extensions"), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  const loadExtensionSource = options.transformed
    ? `import { createJiti } from ${JSON.stringify(JITI_PATH)};
export default async function (pi) {
  const jiti = createJiti(import.meta.url, { moduleCache: false, tryNative: false });
  const mod = await jiti.import(${JSON.stringify(pathToFileURL(EXTENSION_PATH).href)});
  const factory = mod.default ?? mod;
  await factory(pi);
}
`
    : options.activateBuildTool === true
      ? `import { createProgrammaticPromptExtension } from ${JSON.stringify(pathToFileURL(EXTENSION_PATH).href)};
export default createProgrammaticPromptExtension({ activateBuildTool: true });
`
      : `export { default } from ${JSON.stringify(pathToFileURL(EXTENSION_PATH).href)};\n`;
  writeFileSync(join(agentDir, "extensions", "load-programmatic-prompt.ts"), loadExtensionSource);
  const specPath = join(agentDir, "programmatic-prompt.ts");
  if (specSource !== undefined) writeFileSync(specPath, specSource);
  return { agentDir, cwd, specPath };
}

function makeUI(
  notifications: Notification[],
  selections: Array<string | undefined>,
): ExtensionUIContext {
  return {
    notify(message: string, type?: "info" | "warning" | "error") {
      notifications.push({ message, type });
    },
    select(_title: string, _options: string[]): Promise<string | undefined> {
      return Promise.resolve(selections.shift());
    },
  } as unknown as ExtensionUIContext;
}

async function openHarness(
  fixture: Fixture,
  sessionManager = SessionManager.inMemory(fixture.cwd),
): Promise<Harness> {
  process.env[ENV_AGENT_DIR] = fixture.agentDir;

  const settingsManager = SettingsManager.create(fixture.cwd, fixture.agentDir);
  settingsManager.applyOverrides({ cacheWarming: "off" });
  const modelRuntime = await ModelRuntime.create({
    authPath: join(fixture.agentDir, "auth.json"),
    modelsPath: join(fixture.agentDir, "models.json"),
    allowModelNetwork: false,
  });
  const resolved = resolveCliModel({
    cliModel: MODEL,
    inlineApiKey: true,
    modelRuntime,
  });
  if (resolved.error) throw new Error(resolved.error);
  if (!resolved.model) throw new Error(`Model not found: ${MODEL}`);
  const model = resolved.model;
  await modelRuntime.setRuntimeApiKey(model.provider, "placeholder");

  const sessionRef: { current?: AgentSession } = {};
  let captured: string | undefined;
  const prompts: string[] = [];
  const capture = (pi: ExtensionAPI): void => {
    pi.on("before_agent_start", (event) => {
      captured = event.systemPrompt;
      if (event.messageType === "user") prompts.push(event.prompt);
    });
    pi.on("agent_start", (_event, ctx) => {
      captured = ctx.getSystemPrompt();
      sessionRef.current?.agent.abort();
    });
  };

  const resourceLoader = new DefaultResourceLoader({
    cwd: fixture.cwd,
    agentDir: fixture.agentDir,
    settingsManager,
    extensionFactories: [{ name: "capture", builtin: true, replaceable: true, factory: capture }],
    disabledBuiltinExtensions: ["mcp"],
    noSkills: true,
    noContextFiles: true,
  });
  await resourceLoader.reload();

  const { session } = await createAgentSession({
    cwd: fixture.cwd,
    agentDir: fixture.agentDir,
    model,
    modelRuntime,
    settingsManager,
    resourceLoader,
    sessionManager,
  });
  sessionRef.current = session;

  const notifications: Notification[] = [];
  const selections: Array<string | undefined> = [];
  await session.bindExtensions({ uiContext: makeUI(notifications, selections) });

  return {
    agentDir: fixture.agentDir,
    cwd: fixture.cwd,
    session,
    notifications,
    selections,
    prompts,
    specPath: fixture.specPath,
    async runCommand(text: string): Promise<void> {
      await session.prompt(text);
    },
    async sendPrompt(text: string): Promise<string> {
      captured = undefined;
      try {
        await session.prompt(text);
      } catch (error) {
        if (captured === undefined) throw error;
      }
      if (captured === undefined) {
        throw new Error("System prompt was not captured.");
      }
      return captured;
    },
    dispose(): void {
      session.dispose();
      if (originalAgentDir === undefined) {
        delete process.env[ENV_AGENT_DIR];
      } else {
        process.env[ENV_AGENT_DIR] = originalAgentDir;
      }
    },
  };
}

function toolText(
  result: Awaited<
    ReturnType<NonNullable<ReturnType<AgentSession["getToolDefinition"]>>["execute"]>
  >,
): string {
  const content = result.content[0];
  assert.ok(content);
  if (content.type !== "text") throw new Error("expected text content");
  return content.text;
}

describe("programmatic prompt extension", () => {
  test("exports an extension factory", () => {
    assert.equal(typeof extension, "function");
  });

  test("keeps the authored prompt fixed across turns and reloads on /reload", async () => {
    const fixture = makeFixture(
      `export default (snapshot) => \`AUTHORED PROMPT\\n[cwd:\${snapshot.options.cwd}]\\n[has-base:\${snapshot.basePrompt.includes("You are a coding assistant")}]\`;`,
    );
    const harness = await openHarness(fixture);
    try {
      const first = await harness.sendPrompt("first");
      assert.match(first, /AUTHORED PROMPT/);
      assert.match(first, /\[cwd:/);
      assert.match(first, /\[has-base:true\]/);

      writeFileSync(harness.specPath, `export default () => "CHANGED PROMPT";`);
      const second = await harness.sendPrompt("second");
      assert.equal(second, first);

      await harness.session.reload();
      const third = await harness.sendPrompt("third");
      assert.equal(third, "CHANGED PROMPT");
    } finally {
      harness.dispose();
    }
  });

  test("stays inert when the spec file is missing, then loads after /reload", async () => {
    const fixture = makeFixture();
    const harness = await openHarness(fixture);
    try {
      const first = await harness.sendPrompt("first");
      assert.match(first, /You are a coding assistant/);
      assert.deepEqual(harness.notifications, []);

      writeFileSync(harness.specPath, `export default () => "LOADED PROMPT";`);
      await harness.session.reload();
      const second = await harness.sendPrompt("second");
      assert.equal(second, "LOADED PROMPT");
    } finally {
      harness.dispose();
    }
  });

  test("freezes fallback on error, notifies once, and recovers after /reload", async () => {
    const fixture = makeFixture(`export default () => { throw new Error("boom"); };`);
    const harness = await openHarness(fixture);
    try {
      const first = await harness.sendPrompt("first");
      assert.match(first, /You are a coding assistant/);
      assert.equal(harness.notifications.length, 1);
      assert.equal(harness.notifications[0]?.type, "error");
      assert.match(harness.notifications[0]?.message ?? "", /boom/);
      assert.match(harness.notifications[0]?.message ?? "", /\/reload/);

      writeFileSync(harness.specPath, `export default () => "FIXED PROMPT";`);
      const second = await harness.sendPrompt("second");
      assert.equal(second, first);
      assert.equal(harness.notifications.length, 1);

      await harness.session.reload();
      const third = await harness.sendPrompt("third");
      assert.equal(third, "FIXED PROMPT");
      assert.equal(harness.notifications.length, 1);
    } finally {
      harness.dispose();
    }
  });

  test("re-evaluates the spec in a fresh session runtime", async () => {
    const fixture = makeFixture(`export default () => "ONE";`);
    const firstHarness = await openHarness(fixture);
    try {
      assert.equal(await firstHarness.sendPrompt("first"), "ONE");
    } finally {
      firstHarness.dispose();
    }

    writeFileSync(fixture.specPath, `export default () => "TWO";`);
    const secondHarness = await openHarness(fixture);
    try {
      assert.equal(await secondHarness.sendPrompt("second"), "TWO");
    } finally {
      secondHarness.dispose();
    }
  });

  test("re-evaluates the spec when resuming a persisted session", async () => {
    const fixture = makeFixture(`export default () => "BEFORE RESUME";`);
    const sessionsDir = join(fixture.agentDir, "sessions");
    const firstHarness = await openHarness(
      fixture,
      SessionManager.create(fixture.cwd, sessionsDir),
    );
    let sessionFile: string | undefined;
    try {
      assert.equal(await firstHarness.sendPrompt("first"), "BEFORE RESUME");
      sessionFile = firstHarness.session.sessionFile;
      assert.ok(sessionFile);
    } finally {
      firstHarness.dispose();
    }

    writeFileSync(fixture.specPath, `export default () => "AFTER RESUME";`);
    const resumedHarness = await openHarness(
      fixture,
      SessionManager.open(sessionFile, sessionsDir, fixture.cwd),
    );
    try {
      assert.equal(await resumedHarness.sendPrompt("second"), "AFTER RESUME");
    } finally {
      resumedHarness.dispose();
    }
  });
});

describe("programmatic-prompt slash command", () => {
  test("build sends the local docs workflow to the agent", async () => {
    const fixture = makeFixture();
    const harness = await openHarness(fixture);
    try {
      await harness.runCommand("/programmatic-prompt build");
      await harness.session.waitForIdle();

      assert.equal(harness.notifications[0]?.type, "info");
      assert.match(harness.notifications[0]?.message ?? "", /sent to the agent/);
      const kickoff = harness.prompts[0] ?? "";
      assert.ok(kickoff.includes("What would you like to change about the system prompt?"));
      assert.ok(kickoff.includes(join(REPO_DIR, "docs", "how-to", "setup-with-agent.md")));
      assert.ok(kickoff.includes(join(REPO_DIR, "docs", "reference", "prompt-snapshot.md")));
      assert.ok(kickoff.includes(fixture.agentDir));

      await harness.runCommand("/programmatic-prompt build remove the docs section");
      await harness.session.waitForIdle();

      assert.match(harness.prompts[1] ?? "", /remove the docs section/);
    } finally {
      harness.dispose();
    }
  });

  test("registers the build tool only after build and removes it on reload", async () => {
    const fixture = makeFixture(`export default () => "AUTHORED";`);
    const harness = await openHarness(fixture);
    try {
      assert.equal(harness.session.getToolDefinition("show_programmatic_prompt"), undefined);

      await harness.runCommand("/programmatic-prompt build");
      await harness.session.waitForIdle();

      const definition = harness.session.getToolDefinition("show_programmatic_prompt");
      assert.ok(definition);
      assert.deepEqual(definition.annotations, {
        readOnlyHint: true,
        idempotentHint: true,
        destructiveHint: false,
        openWorldHint: false,
      });
      assert.equal(definition.executionMode, "sequential");

      await harness.runCommand("/programmatic-prompt build again");
      await harness.session.waitForIdle();
      assert.ok(harness.session.getToolDefinition("show_programmatic_prompt"));

      await harness.session.reload();
      assert.equal(harness.session.getToolDefinition("show_programmatic_prompt"), undefined);
    } finally {
      harness.dispose();
    }
  });

  test("activates the build tool at startup for eval runtimes", async () => {
    const fixture = makeFixture(undefined, { activateBuildTool: true });
    const harness = await openHarness(fixture);
    try {
      const definition = harness.session.getToolDefinition("show_programmatic_prompt");
      assert.ok(definition);

      const result = await definition.execute("tool-call", {}, undefined, undefined, {} as never);
      assert.equal(result.isError, true);
      assert.match(toolText(result), /no prompt snapshot has been captured yet/);
    } finally {
      harness.dispose();
    }
  });

  test("build tool reports status, active-session comparison, and spec errors", async () => {
    const fixture = makeFixture(`export default () => "STABLE";`);
    const harness = await openHarness(fixture);
    try {
      await harness.runCommand("/programmatic-prompt build");
      await harness.session.waitForIdle();

      const definition = harness.session.getToolDefinition("show_programmatic_prompt");
      assert.ok(definition);
      const call = () => definition.execute("tool-call", {}, undefined, undefined, {} as never);

      const matching = await call();
      assert.equal(matching.isError, undefined);
      const matchingText = toolText(matching);
      assert.ok(matchingText.includes(`Spec: ${harness.specPath}`));
      assert.ok(matchingText.includes("Status: authored prompt"));
      assert.ok(matchingText.includes("Session: matches the active session prompt"));
      assert.ok(matchingText.endsWith("Prompt:\nSTABLE"));

      writeFileSync(harness.specPath, `export default () => "CHANGED";`);
      const differing = await call();
      assert.ok(toolText(differing).includes("Session: differs from the active session prompt"));
      assert.ok(toolText(differing).endsWith("Prompt:\nCHANGED"));

      writeFileSync(harness.specPath, `export default () => undefined;`);
      const passThrough = await call();
      assert.ok(toolText(passThrough).includes("Status: no override (pass-through)"));

      rmSync(harness.specPath);
      const missing = await call();
      assert.ok(toolText(missing).includes("Status: no override (missing spec)"));

      writeFileSync(harness.specPath, `export default () => { throw new Error("tool boom"); };`);
      const failing = await call();
      assert.equal(failing.isError, true);
      assert.match(toolText(failing), /Resolution error: .*tool boom/);
    } finally {
      harness.dispose();
    }
  });

  test("checks the latest spec file before the first turn without applying it", async () => {
    const fixture = makeFixture(`export default () => "ONE";`);
    const harness = await openHarness(fixture);
    try {
      writeFileSync(harness.specPath, `export default () => "TWO";`);
      await harness.runCommand("/programmatic-prompt check");

      assert.equal(harness.notifications.length, 1);
      assert.equal(harness.notifications[0]?.type, "info");
      assert.match(harness.notifications[0]?.message ?? "", /authored prompt \(3 chars\)/);
      assert.match(harness.notifications[0]?.message ?? "", /not resolved yet/);

      assert.equal(await harness.sendPrompt("first"), "TWO");

      writeFileSync(harness.specPath, `export default () => "CHANGED";`);
      await harness.runCommand("/programmatic-prompt check");
      assert.match(
        harness.notifications[1]?.message ?? "",
        /differs from the active session prompt/,
      );
      assert.match(harness.notifications[1]?.message ?? "", /\/reload/);
    } finally {
      harness.dispose();
    }
  });

  test("reports matching previews and no-override specs", async () => {
    const fixture = makeFixture(`export default () => "STABLE";`);
    const harness = await openHarness(fixture);
    try {
      assert.equal(await harness.sendPrompt("first"), "STABLE");
      await harness.runCommand("/programmatic-prompt check");
      assert.match(harness.notifications[0]?.message ?? "", /matches the active session prompt/);

      writeFileSync(harness.specPath, `export default () => undefined;`);
      await harness.runCommand("/programmatic-prompt check");
      assert.match(harness.notifications[1]?.message ?? "", /no override/);

      writeFileSync(harness.specPath, `export default () => { throw new Error("check boom"); };`);
      await harness.runCommand("/programmatic-prompt check");
      assert.equal(harness.notifications[2]?.type, "error");
      assert.match(harness.notifications[2]?.message ?? "", /Result: error: .*check boom/);
    } finally {
      harness.dispose();
    }
  });

  test("echo previews an edited spec through a jiti-transformed extension", async () => {
    const fixture = makeFixture(`export default () => "ONE";`, { transformed: true });
    const harness = await openHarness(fixture);
    try {
      assert.equal(await harness.sendPrompt("first"), "ONE");
      writeFileSync(harness.specPath, `export default () => "TWO";`);
      harness.selections.push("Show in transcript (collapsed)");
      await harness.runCommand("/programmatic-prompt echo");

      const entry = harness.session.sessionManager
        .getEntries()
        .find(
          (candidate) =>
            candidate.type === "custom" && candidate.customType === "programmatic-prompt-preview",
        );
      assert.ok(entry);
      if (entry.type !== "custom") throw new Error("expected a custom entry");
      assert.deepEqual(entry.data, { content: "TWO" });
    } finally {
      harness.dispose();
    }
  });

  test("echo adds the latest spec preview to the transcript", async () => {
    const fixture = makeFixture(`export default () => "ECHO PREVIEW";`);
    const harness = await openHarness(fixture);
    try {
      harness.selections.push("Show in transcript (collapsed)");
      await harness.runCommand("/programmatic-prompt echo");

      assert.equal(harness.selections.length, 0);
      assert.match(harness.notifications[0]?.message ?? "", /added to the transcript/);
      const entry = harness.session.sessionManager
        .getEntries()
        .find(
          (candidate) =>
            candidate.type === "custom" && candidate.customType === "programmatic-prompt-preview",
        );
      assert.ok(entry);
      assert.equal(entry.type, "custom");
      if (entry.type !== "custom") throw new Error("expected a custom entry");
      assert.deepEqual(entry.data, { content: "ECHO PREVIEW" });
    } finally {
      harness.dispose();
    }
  });

  test("echo can send the preview to the agent", async () => {
    const fixture = makeFixture(`export default () => "SEND PREVIEW";`);
    const harness = await openHarness(fixture);
    try {
      harness.selections.push("Send to agent");
      await harness.runCommand("/programmatic-prompt echo");
      assert.match(harness.notifications[0]?.message ?? "", /sent to the agent/);
    } finally {
      harness.dispose();
    }
  });

  test("echo cancels without adding an entry and reports spec errors", async () => {
    const fixture = makeFixture(`export default () => "CANCELLED";`);
    const harness = await openHarness(fixture);
    try {
      harness.selections.push("Cancel");
      await harness.runCommand("/programmatic-prompt echo");
      assert.equal(harness.notifications.length, 0);

      writeFileSync(harness.specPath, `export default () => { throw new Error("echo boom"); };`);
      await harness.runCommand("/programmatic-prompt echo");
      assert.equal(harness.notifications[0]?.type, "error");
      assert.match(harness.notifications[0]?.message ?? "", /echo boom/);
    } finally {
      harness.dispose();
    }
  });

  test("reports usage for missing, unknown, and extra arguments", async () => {
    const fixture = makeFixture(`export default () => "USAGE";`);
    const harness = await openHarness(fixture);
    try {
      for (const command of [
        "/programmatic-prompt",
        "/programmatic-prompt unknown",
        "/programmatic-prompt check extra",
      ]) {
        await harness.runCommand(command);
        assert.equal(harness.notifications.at(-1)?.type, "error");
        assert.match(harness.notifications.at(-1)?.message ?? "", /Usage:/);
      }
    } finally {
      harness.dispose();
    }
  });
});
