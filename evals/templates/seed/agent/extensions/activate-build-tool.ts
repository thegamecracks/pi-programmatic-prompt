// @ts-expect-error The staged container places the package at this absolute path.
import { createProgrammaticPromptExtension } from "/opt/pi-programmatic-prompt/src/extension.ts";
/** Eval-only wrapper that loads the package extension with the build preview tool active. */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** Factory shape used by the staged package extension module. */
type ExtensionFactory = (options: { activateBuildTool: boolean }) => (pi: ExtensionAPI) => void;

const createExtension = createProgrammaticPromptExtension as ExtensionFactory;

export default createExtension({ activateBuildTool: true });
