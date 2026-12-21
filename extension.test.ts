import assert from "node:assert/strict";
import { describe, test } from "bun:test";

import extension from "./extension.ts";

describe("extension entry", () => {
  test("exports an extension factory", () => {
    assert.equal(typeof extension, "function");
  });
});
