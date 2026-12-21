import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, test } from "bun:test";
import {
  createAgentSession,
  DefaultResourceLoader,
  ModelRuntime,
  resolveCliModel,
  SessionManager,
  SettingsManager,
  type AgentSession,
  type ExtensionAPI,
  type ExtensionUIContext,
} from "@earendil-works/pi-coding-agent";

import extension from "./extension.ts";

const REPO_DIR = dirname(fileURLToPath(import.meta.url));
const EXTENSION_PATH = join(REPO_DIR, "extension.ts");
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
  specPath: string;
  sendPrompt(text: string): Promise<string>;
  dispose(): void;
}

interface Fixture {
  agentDir: string;
  cwd: string;
  specPath: string;
}

function makeFixture(specSource?: string): Fixture {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-extension-"));
  tempRoots.push(root);
  const agentDir = join(root, "agent");
  const cwd = join(root, "project");
  mkdirSync(join(agentDir, "extensions"), { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(
    join(agentDir, "extensions", "load-programmatic-prompt.ts"),
    `export { default } from ${JSON.stringify(pathToFileURL(EXTENSION_PATH).href)};\n`,
  );
  const specPath = join(agentDir, "programmatic-prompt.ts");
  if (specSource !== undefined) writeFileSync(specPath, specSource);
  return { agentDir, cwd, specPath };
}

function makeUI(notifications: Notification[]): ExtensionUIContext {
  return {
    notify(message: string, type?: "info" | "warning" | "error") {
      notifications.push({ message, type });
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
  const capture = (pi: ExtensionAPI): void => {
    pi.on("before_agent_start", (event) => {
      captured = event.systemPrompt;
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
    extensionFactories: [
      { name: "capture", builtin: true, replaceable: true, factory: capture },
    ],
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
  await session.bindExtensions({ uiContext: makeUI(notifications) });

  return {
    agentDir: fixture.agentDir,
    cwd: fixture.cwd,
    session,
    notifications,
    specPath: fixture.specPath,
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
    const fixture = makeFixture(
      `export default () => { throw new Error("boom"); };`,
    );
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
