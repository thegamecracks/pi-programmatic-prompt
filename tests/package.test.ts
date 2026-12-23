import { describe, test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/** Host-provided packages Pi requires extensions to consume as wildcard peers. */
const HOST_PROVIDED_EXTENSION_PACKAGES = [
  "@earendil-works/pi-agent-core",
  "@earendil-works/pi-ai",
  "@earendil-works/pi-coding-agent",
  "@earendil-works/pi-tui",
  "@mariozechner/pi-agent-core",
  "@mariozechner/pi-ai",
  "@mariozechner/pi-coding-agent",
  "@mariozechner/pi-tui",
  "@sinclair/typebox",
  "typebox",
] as const;

interface PackageManifest {
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
}

const manifest = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as PackageManifest;

describe("Pi extension package manifest", () => {
  test("declares host-provided packages as wildcard peer dependencies", () => {
    const dependencies = manifest.dependencies ?? {};
    const devDependencies = manifest.devDependencies ?? {};
    const peerDependencies = manifest.peerDependencies ?? {};

    for (const name of HOST_PROVIDED_EXTENSION_PACKAGES) {
      assert.equal(
        Object.hasOwn(dependencies, name),
        false,
        `${name} must not be declared in dependencies`,
      );

      if (Object.hasOwn(devDependencies, name) || Object.hasOwn(peerDependencies, name)) {
        assert.equal(
          peerDependencies[name],
          "*",
          `${name} must be a peer dependency with a "*" range`,
        );
      }
    }
  });
});
