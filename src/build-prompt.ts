/** Renders the workflow kickoff sent by `/programmatic-prompt build`. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { promptSpecPath } from "./prompt-session.ts";

/** Absolute path to the documentation directory shipped with this package. */
export const packageDocsRoot = fileURLToPath(new URL("../docs/", import.meta.url));

/** Local documentation files the build workflow instructs the agent to read. */
const REQUIRED_DOCS = [
  "how-to/setup-with-agent.md",
  "reference/prompt-snapshot.md",
  "reference/return-contract.md",
  "how-to/customize-prompt-sections.md",
  "examples/programmatic-prompt.md",
  "how-to/capture-and-check-live-prompt.md",
  "how-to/troubleshoot-live-spec.md",
] as const;

/** Inputs for rendering a build workflow kickoff. */
export interface BuildPromptInput {
  /** Absolute documentation directory shipped with this package. */
  readonly docsRoot: string;
  /** Absolute Pi agent directory containing the prompt spec. */
  readonly agentDir: string;
  /** Optional initial change request supplied with the command. */
  readonly request?: string;
}

/** Successful build workflow kickoff with every required doc file present. */
export interface BuildPromptSuccess {
  /** Rendered kickoff prompt for the agent. */
  readonly kickoff: string;
  /** Absent on success. */
  readonly missingDocs?: undefined;
}

/** Failed build workflow kickoff when required local documentation is missing. */
export interface BuildPromptFailure {
  /** Absent on failure. */
  readonly kickoff?: undefined;
  /** Absolute paths of required documentation files that are missing. */
  readonly missingDocs: readonly string[];
}

/** Result of preparing the build workflow kickoff. */
export type BuildPromptResult = BuildPromptSuccess | BuildPromptFailure;

/**
 * Render the `/programmatic-prompt build` workflow using local package documentation paths.
 *
 * @param input Docs root, agent directory, and optional initial request.
 * @returns Either the rendered kickoff or the missing documentation paths.
 */
export function buildPromptKickoff(input: BuildPromptInput): BuildPromptResult {
  const docs = REQUIRED_DOCS.map((relativePath) => ({
    relativePath,
    absolutePath: join(input.docsRoot, relativePath),
  }));
  const missingDocs = docs
    .filter(({ absolutePath }) => !existsSync(absolutePath))
    .map(({ absolutePath }) => absolutePath);
  if (missingDocs.length > 0) {
    return { missingDocs };
  }

  const specPath = promptSpecPath(input.agentDir);
  const docsList = docs
    .map(({ relativePath, absolutePath }) => `- \`${relativePath}\`: \`${absolutePath}\``)
    .join("\n");
  const changeRequest = input.request
    ? `The user's initial request is: ${input.request}`
    : `Ask the user: "What would you like to change about the system prompt?"\nWait for their answer before editing anything.`;

  return {
    kickoff: `You are helping the user configure their pi-programmatic-prompt spec in this Pi session.

## Read the local package documentation first
The installed package's documentation root is:
${input.docsRoot}

Read these files with the read tool instead of fetching the public documentation site, so your instructions match this installed package version:
${docsList}

Start with how-to/setup-with-agent.md, then read the other references relevant to the requested change.

## Understand the change
${changeRequest}

## Guardrails
- Find <agent-dir> from Pi's agent directory. Respect PI_CODING_AGENT_DIR when it is set; otherwise use ~/.pi/agent. For this session, <agent-dir> is: ${input.agentDir}
- The prompt spec path is: ${specPath}
- Check for an existing programmatic-prompt.ts first. Read it and preserve behavior the user did not ask to change.
- Write or edit the default-exported function that receives the prompt snapshot and returns a string based on snapshot.basePrompt and snapshot.options.
- Keep unrelated prompt sections intact, and leave the prompt unchanged when a requested section is absent.
- Do not edit the installed package, SYSTEM.md, APPEND_SYSTEM.md, or AGENTS.md. Only edit the spec at ${specPath}.

## Workflow
1. Read the local documentation listed above.
2. Use the initial request above if present; otherwise ask the user what they would like to change and wait for their answer.
3. Apply the requested change to the prompt spec.
4. Ask the user to run /programmatic-prompt echo and select "Send to agent" so the latest spec preview is sent back to you. Do not ask them to run /reload yet.
5. Compare the preview with the user's requirements. Verify that requested behavior is present, unrelated sections are preserved, and nothing unintended changed. If the user manually pastes preview or check output, verify it the same way; the transcript and cancel choices from echo do not verify anything.
6. If the preview does not match, correct the spec and repeat steps 4-5.
7. Repeat steps 2-6 until the user is satisfied.
8. Once the user is satisfied, suggest starting a /new session for a clean session, or /reload if they want to apply the change while keeping the current session. Note that /reload changes the leading system prompt and invalidates Pi's provider prefix cache, which may increase cost. Do not suggest /reload before the preview is verified.`,
  };
}
