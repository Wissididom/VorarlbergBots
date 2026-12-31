import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkGuild,
  isEnabled,
  isLevellingEnabled,
  missingEnv,
  missingFiles,
} from "./features.ts";

test("missingEnv: unset, empty and blank variables are missing", () => {
  process.env.FEATURES_TEST_SET = "x";
  process.env.FEATURES_TEST_EMPTY = "";
  process.env.FEATURES_TEST_BLANK = " ";
  assert.deepEqual(
    missingEnv(
      "FEATURES_TEST_SET",
      "FEATURES_TEST_EMPTY",
      "FEATURES_TEST_BLANK",
      "FEATURES_TEST_UNSET",
    ),
    ["FEATURES_TEST_EMPTY", "FEATURES_TEST_BLANK", "FEATURES_TEST_UNSET"],
  );
});

test("missingFiles: only existing files are not missing", () => {
  assert.deepEqual(missingFiles("package.json", "missing.json", "commands"), [
    "missing.json",
    "commands",
  ]);
});

test("isEnabled: only if no settings are missing", () => {
  assert.equal(isEnabled({}), true);
  assert.equal(isEnabled({ missingConfig: () => [] }), true);
  assert.equal(isEnabled({ missingConfig: () => ["X"] }), false);
});

test("isLevellingEnabled: only for true", () => {
  const previous = process.env.USE_LEVELLING;
  try {
    for (
      const [value, expected] of [["true", true], ["TRUE", true], [
        "false",
        false,
      ], ["", false]] as const
    ) {
      process.env.USE_LEVELLING = value;
      assert.equal(isLevellingEnabled(), expected);
    }
  } finally {
    if (previous == undefined) delete process.env.USE_LEVELLING;
    else process.env.USE_LEVELLING = previous;
  }
});

test("checkGuild: the bot must be on the configured server", () => {
  assert.equal(checkGuild("1", ["1", "2"]), null);
  assert.match(checkGuild("3", ["1", "2"])!, /not on the server 3/);
  assert.match(checkGuild("", ["1"])!, /not set/);
  assert.match(checkGuild(undefined, ["1"])!, /not set/);
});
