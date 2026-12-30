import { afterAll, describe, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { getSystemMessageText } from "@earendil-works/pi-ai";
import {
  convertToLlm,
  createAgentSession,
  DefaultResourceLoader,
  type ExtensionAPI,
  type ExtensionUIContext,
  ModelRuntime,
  resolveCliModel,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";

import { createProgrammaticPromptExtension } from "../src/extension.ts";
import { extractSystemPromptFromPayload } from "../src/live-session.ts";

const MODEL = "openai/gpt-6.2-sol";
const ENV_AGENT_DIR = "PI_CODING_AGENT_DIR";
const tempRoots: string[] = [];
const originalAgentDir = process.env[ENV_AGENT_DIR];

afterAll(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
  if (originalAgentDir === undefined) delete process.env[ENV_AGENT_DIR];
  else process.env[ENV_AGENT_DIR] = originalAgentDir;
});

interface Capture {
  transcript?: unknown[];
  payload?: unknown;
}

async function runWithTranscriptCapture(): Promise<Capture> {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-cached-compaction-"));
  tempRoots.push(root);
  const agentDir = join(root, "agent");
  const cwd = join(root, "project");
  mkdirSync(agentDir, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  writeFileSync(
    join(agentDir, "programmatic-prompt.ts"),
    `export default () => "AUTHORED PROMPT";`,
  );
  process.env[ENV_AGENT_DIR] = agentDir;

  const settingsManager = SettingsManager.create(cwd, agentDir);
  settingsManager.applyOverrides({ cacheWarming: "off" });
  const modelRuntime = await ModelRuntime.create({
    authPath: join(agentDir, "auth.json"),
    modelsPath: join(agentDir, "models.json"),
    allowModelNetwork: false,
  });
  const resolved = resolveCliModel({ cliModel: MODEL, inlineApiKey: true, modelRuntime });
  if (resolved.error) throw new Error(resolved.error);
  if (!resolved.model) throw new Error(`Model not found: ${MODEL}`);
  const model = resolved.model;
  await modelRuntime.setRuntimeApiKey(model.provider, "placeholder");

  const capture: Capture = {};
  const cachedCompactionLike = (pi: ExtensionAPI): void => {
    pi.on("context_with_system", (event) => {
      capture.transcript = [...event.messages];
    });
    pi.on("before_provider_request", (event) => {
      capture.payload = event.payload;
    });
  };

  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir,
    settingsManager,
    extensionFactories: [
      {
        name: "cached-compaction-like",
        builtin: true,
        replaceable: true,
        factory: cachedCompactionLike,
      },
      {
        name: "programmatic-prompt",
        builtin: true,
        replaceable: true,
        factory: createProgrammaticPromptExtension(),
      },
    ],
    disabledBuiltinExtensions: ["mcp"],
    noSkills: true,
    noContextFiles: true,
  });
  await resourceLoader.reload();

  const { session } = await createAgentSession({
    cwd,
    agentDir,
    model,
    modelRuntime,
    settingsManager,
    resourceLoader,
    sessionManager: SessionManager.inMemory(cwd),
  });
  const uiContext = {
    notify() {},
  } as unknown as ExtensionUIContext;
  await session.bindExtensions({ uiContext });

  const originalStreamFunction = session.agent.streamFunction;
  session.agent.streamFunction = async (streamModel, context, streamOptions) =>
    originalStreamFunction(streamModel, context, {
      ...streamOptions,
      fetch: (() => {
        session.agent.abort();
        return Promise.reject(new Error("Provider request intercepted before network access."));
      }) as unknown as typeof fetch,
    });

  try {
    await session.prompt("hello").catch(() => {});
  } finally {
    session.dispose();
    if (originalAgentDir === undefined) delete process.env[ENV_AGENT_DIR];
    else process.env[ENV_AGENT_DIR] = originalAgentDir;
  }
  return capture;
}

describe("cached compaction transcript compatibility", () => {
  test("context_with_system transcript replays the authored prompt that reaches the provider", async () => {
    const capture = await runWithTranscriptCapture();
    assert.ok(capture.transcript, "expected a context_with_system transcript");
    assert.ok(capture.payload, "expected a provider payload");

    const llmMessages = convertToLlm(capture.transcript as Parameters<typeof convertToLlm>[0]);
    const transcriptHead = llmMessages[0];
    assert.equal(transcriptHead?.role, "system");
    const replayedPrompt = getSystemMessageText(transcriptHead);
    const providerPrompt = extractSystemPromptFromPayload(capture.payload);

    assert.equal(replayedPrompt, "AUTHORED PROMPT");
    assert.equal(replayedPrompt, providerPrompt);
  });
});
