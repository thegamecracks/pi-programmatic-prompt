/**
 * Network-free in-memory Pi session used by the CLI to inspect live prompt layers and capture
 * snapshots.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  type AgentSession,
  createAgentSession,
  createCodemodeExtension,
  createToolSearchExtension,
  DefaultResourceLoader,
  type ExtensionAPI,
  type ExtensionUIContext,
  getAgentDir,
  ModelRuntime,
  resolveCliModel,
  SessionManager,
  SettingsManager,
} from "@earendil-works/pi-coding-agent";

import { CAPTURE_PATH_ENV } from "./capture.ts";
import { parsePromptSnapshot, type PromptSnapshot } from "./prompt-snapshot.ts";

/** Prompt layers the CLI can inspect. */
export type LayerSelection = "extension" | "provider" | "both";

/** Options for a network-free live prompt inspection. */
export interface LivePromptOptions {
  /** Layer or layers to capture. */
  readonly selection: LayerSelection;
  /** Target working directory; defaults to the current directory. */
  readonly cwd?: string;
  /** Pi config directory; defaults to Pi's agent directory. */
  readonly agentDir?: string;
  /** Model identity override such as `openai/gpt-6.2-sol`. */
  readonly model?: string;
  /** Disable discovered and configured extensions. */
  readonly noExtensions?: boolean;
  /** Disable skill discovery. */
  readonly noSkills?: boolean;
  /** Disable AGENTS.md and CLAUDE.md discovery. */
  readonly noContextFiles?: boolean;
}

/** Captured prompt layers and extension diagnostics. */
export interface LivePromptResult {
  /** Prompt exposed to extensions through `ctx.getSystemPrompt()`. */
  readonly extension?: string;
  /** System prompt extracted from the final provider payload. */
  readonly provider?: string;
  /** Programmatic-prompt spec errors reported during the run. */
  readonly diagnostics: string[];
}

/** Prompt text submitted to the in-memory session to trigger prompt construction. */
const PROMPT_TEXT = "read-system-prompt";

/** Placeholder runtime API key; the intercepted transport never sends it. */
const DUMMY_API_KEY = "read-system-prompt-placeholder";

/**
 * Narrow a value to a non-null, non-array record.
 *
 * @param value Value to inspect.
 * @returns True when `value` is a plain object record.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extract text from a provider payload value.
 *
 * @param value Payload value that may contain prompt text.
 * @returns Joined text, or undefined when no text is present.
 */
function textFrom(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    const parts = value
      .map((part) => textFrom(part))
      .filter((part): part is string => part !== undefined && part.length > 0);
    return parts.length > 0 ? parts.join("\n") : undefined;
  }
  if (!isRecord(value)) return undefined;
  if (typeof value["text"] === "string") return value["text"];
  if (typeof value["content"] === "string") return value["content"];
  if (Array.isArray(value["content"])) return textFrom(value["content"]);
  if (value["parts"] !== undefined) return textFrom(value["parts"]);
  return undefined;
}

/**
 * Extract the system prompt from a final provider request payload. Handles OpenAI chat/responses,
 * Anthropic messages, and Google generative AI payload shapes.
 *
 * @param payload Final payload passed to Pi's provider transport.
 * @returns The joined system prompt text.
 * @throws Error when the payload is not an object or contains no system prompt.
 */
export function extractSystemPromptFromPayload(payload: unknown): string {
  if (!isRecord(payload)) {
    throw new Error("Provider payload is not an object; cannot extract the system prompt.");
  }

  const chunks: string[] = [];
  const add = (value: unknown): void => {
    const text = textFrom(value);
    if (text !== undefined && text.length > 0) chunks.push(text);
  };

  for (const key of ["system", "systemInstruction", "system_instruction", "instructions"]) {
    if (key in payload) add(payload[key]);
  }
  if (isRecord(payload["config"])) {
    for (const key of ["system", "systemInstruction", "system_instruction", "instructions"]) {
      if (key in payload["config"]) add(payload["config"][key]);
    }
  }
  for (const key of ["messages", "input", "contents"]) {
    const entries = payload[key];
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!isRecord(entry)) continue;
      if (entry["role"] !== "system" && entry["role"] !== "developer") continue;
      add(entry["content"] ?? entry["text"] ?? entry);
    }
  }

  if (chunks.length === 0) {
    throw new Error("Could not find a system prompt in the provider payload.");
  }
  return chunks.join("\n\n");
}

/**
 * Ensure prompt text ends with a newline.
 *
 * @param text Prompt text to terminate.
 * @returns Text ending with one newline.
 */
function ensureTrailingNewline(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}

/**
 * Format captured layers for CLI output.
 *
 * @param selection Layer selection determining which sections to print.
 * @param prompts Captured prompt layers.
 * @returns Prompt text with section headers when both layers are selected.
 * @throws Error when a selected layer was not captured.
 */
export function formatSystemPrompts(selection: LayerSelection, prompts: LivePromptResult): string {
  if (selection === "extension") {
    if (prompts.extension === undefined)
      throw new Error("Extension system prompt was not captured.");
    return ensureTrailingNewline(prompts.extension);
  }
  if (selection === "provider") {
    if (prompts.provider === undefined) throw new Error("Provider system prompt was not captured.");
    return ensureTrailingNewline(prompts.provider);
  }
  if (prompts.extension === undefined) throw new Error("Extension system prompt was not captured.");
  if (prompts.provider === undefined) throw new Error("Provider system prompt was not captured.");
  return (
    `===== extension =====\n${ensureTrailingNewline(prompts.extension)}` +
    `===== provider =====\n${ensureTrailingNewline(prompts.provider)}`
  );
}

/**
 * Select the model used to build prompts.
 *
 * @param modelRuntime Runtime model catalog.
 * @param settingsManager Pi settings providing the default model.
 * @param override Optional CLI model override.
 * @returns The resolved model.
 * @throws Error when the override or catalog cannot provide a model.
 */
function selectModel(
  modelRuntime: ModelRuntime,
  settingsManager: SettingsManager,
  override?: string,
) {
  if (override !== undefined) {
    const resolved = resolveCliModel({ cliModel: override, inlineApiKey: true, modelRuntime });
    if (resolved.error) throw new Error(resolved.error);
    if (!resolved.model) throw new Error(`Model not found: ${override}`);
    return resolved.model;
  }

  const defaultProvider = settingsManager.getDefaultProvider();
  const defaultModelId = settingsManager.getDefaultModel();
  if (defaultProvider && defaultModelId) {
    const exact = modelRuntime.getModel(defaultProvider, defaultModelId);
    if (exact) return exact;
    const resolved = resolveCliModel({
      cliModel: `${defaultProvider}/${defaultModelId}`,
      inlineApiKey: true,
      modelRuntime,
    });
    if (resolved.model) return resolved.model;
  }

  const fallback = modelRuntime.getModels()[0];
  if (!fallback) throw new Error("No chat models are available in the model catalog.");
  return fallback;
}

/**
 * Run a prompt through Pi's normal resources in an in-memory session with an intercepted transport.
 * Optionally asks the extension to write the snapshot it receives to `capturePath`.
 *
 * @param options Live prompt inspection options.
 * @param capturePath Optional snapshot handoff path read by the extension.
 * @returns Captured prompt layers and programmatic-prompt diagnostics.
 */
async function runLiveSession(
  options: LivePromptOptions,
  capturePath?: string,
): Promise<LivePromptResult> {
  const agentDir = resolve(options.agentDir ?? getAgentDir());
  const previousAgentDir = process.env["PI_CODING_AGENT_DIR"];
  process.env["PI_CODING_AGENT_DIR"] = agentDir;
  try {
    return await runLiveSessionInDir(options, agentDir, capturePath);
  } finally {
    if (previousAgentDir === undefined) {
      delete process.env["PI_CODING_AGENT_DIR"];
    } else {
      process.env["PI_CODING_AGENT_DIR"] = previousAgentDir;
    }
  }
}

/**
 * Run the in-memory session with the agent directory already applied to `PI_CODING_AGENT_DIR`, so
 * extensions that call `getAgentDir()` agree with the CLI.
 *
 * @param options Live prompt inspection options.
 * @param agentDir Resolved agent directory.
 * @param capturePath Optional snapshot handoff path read by the extension.
 * @returns Captured prompt layers and programmatic-prompt diagnostics.
 */
async function runLiveSessionInDir(
  options: LivePromptOptions,
  agentDir: string,
  capturePath?: string,
): Promise<LivePromptResult> {
  const selection = options.selection;
  const wantExtension = selection === "extension" || selection === "both";
  const wantProvider = selection === "provider" || selection === "both";
  const cwd = resolve(options.cwd ?? process.cwd());

  const settingsManager = SettingsManager.create(cwd, agentDir);
  settingsManager.applyOverrides({ cacheWarming: "off" });

  const modelRuntime = await ModelRuntime.create({
    authPath: resolve(agentDir, "auth.json"),
    modelsPath: resolve(agentDir, "models.json"),
    allowModelNetwork: false,
  });
  const model = selectModel(modelRuntime, settingsManager, options.model);
  if (wantProvider && model.api === "pi-virtual") {
    throw new Error(
      `Cannot capture the provider prompt for virtual model ${model.provider}/${model.id}; pass --model with a physical model.`,
    );
  }
  await modelRuntime.setRuntimeApiKey(model.provider, DUMMY_API_KEY);

  const capture: { extension?: string; providerPayload?: unknown } = {};
  const diagnostics: string[] = [];
  const sessionRef: { current?: AgentSession } = {};

  const captureExtension = (pi: ExtensionAPI): void => {
    pi.on("agent_start", (_event, ctx) => {
      capture.extension = ctx.getSystemPrompt();
      if (selection === "extension") sessionRef.current?.agent.abort();
    });
    if (wantProvider) {
      pi.on("before_provider_request", (event) => {
        capture.providerPayload = event.payload;
      });
    }
  };

  const resourceLoader = new DefaultResourceLoader({
    cwd,
    agentDir,
    settingsManager,
    extensionFactories: [
      {
        name: "codemode",
        builtin: true,
        replaceable: true,
        factory: createCodemodeExtension(),
      },
      {
        name: "tool_search",
        builtin: true,
        replaceable: true,
        factory: createToolSearchExtension(),
      },
      captureExtension,
    ],
    disabledBuiltinExtensions: ["mcp"],
    ...(options.noExtensions !== undefined ? { noExtensions: options.noExtensions } : {}),
    ...(options.noSkills !== undefined ? { noSkills: options.noSkills } : {}),
    ...(options.noContextFiles !== undefined ? { noContextFiles: options.noContextFiles } : {}),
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
  sessionRef.current = session;

  const uiContext = {
    notify(message: string, type?: "info" | "warning" | "error") {
      if (type === "error" && message.startsWith("programmatic-prompt failed:")) {
        diagnostics.push(message);
      }
    },
  } as unknown as ExtensionUIContext;
  await session.bindExtensions({ uiContext });

  const originalStreamFunction = session.agent.streamFunction;
  const interceptedFetch = Object.assign(
    () => {
      session.agent.abort();
      return Promise.reject(new Error("Provider request intercepted before network access."));
    },
    { preconnect: () => Promise.resolve() },
  ) as unknown as typeof fetch;
  session.agent.streamFunction = async (streamModel, context, streamOptions) =>
    originalStreamFunction(streamModel, context, {
      ...streamOptions,
      fetch: interceptedFetch,
    });

  const previousCapturePath = process.env[CAPTURE_PATH_ENV];
  if (capturePath !== undefined) {
    process.env[CAPTURE_PATH_ENV] = capturePath;
  } else {
    delete process.env[CAPTURE_PATH_ENV];
  }

  try {
    try {
      await session.prompt(PROMPT_TEXT);
    } catch (error) {
      if (
        (wantExtension && capture.extension === undefined) ||
        (wantProvider && capture.providerPayload === undefined)
      ) {
        throw error;
      }
    }

    const result: LivePromptResult = { diagnostics };
    if (wantExtension) {
      if (capture.extension === undefined)
        throw new Error("Extension system prompt was not captured.");
      (result as { extension?: string }).extension = capture.extension;
    }
    if (wantProvider) {
      if (capture.providerPayload === undefined) {
        throw new Error("Provider payload was not captured.");
      }
      (result as { provider?: string }).provider = extractSystemPromptFromPayload(
        capture.providerPayload,
      );
    }
    return result;
  } finally {
    if (previousCapturePath === undefined) {
      delete process.env[CAPTURE_PATH_ENV];
    } else {
      process.env[CAPTURE_PATH_ENV] = previousCapturePath;
    }
    session.dispose();
  }
}

/**
 * Inspect the live extension and/or provider prompt without network access.
 *
 * @param options Live prompt inspection options.
 * @returns Captured prompt layers and diagnostics.
 */
export async function readLivePrompts(options: LivePromptOptions): Promise<LivePromptResult> {
  return await runLiveSession(options);
}

/**
 * Capture the exact snapshot the extension builds before resolving its session prompt.
 *
 * @param options Live prompt inspection options controlling cwd, agent dir, and model.
 * @returns The validated snapshot captured from the in-memory session.
 * @throws Error when no snapshot is written or it fails snapshot validation.
 */
export async function captureLiveSnapshot(options: LivePromptOptions): Promise<PromptSnapshot> {
  const root = mkdtempSync(join(tmpdir(), "pi-programmatic-prompt-capture-"));
  const capturePath = join(root, "snapshot.json");
  try {
    await runLiveSession({ ...options, selection: "extension" }, capturePath);
    let raw: string;
    try {
      raw = readFileSync(capturePath, "utf8");
    } catch {
      throw new Error(
        "The programmatic-prompt extension did not capture a snapshot. Check that it is installed and enabled.",
      );
    }
    return parsePromptSnapshot(JSON.parse(raw) as unknown);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
