import assert from "node:assert/strict";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadLogConfig } from "../src/logging.js";

test("loadLogConfig: works in an instance directory without node_modules", async () => {
  const cwd = process.cwd();
  const instance = mkdtempSync(join(tmpdir(), "vorarlbergbots-test-"));
  try {
    copyFileSync("log-config.example.ts", join(instance, "log-config.ts"));
    process.chdir(instance);
    const { loggingChannel, events } = await loadLogConfig();
    assert.equal(loggingChannel, "1234567890");
    assert.equal(events[0].name, "messageDelete");
  } finally {
    process.chdir(cwd);
    rmSync(instance, { recursive: true });
  }
});
