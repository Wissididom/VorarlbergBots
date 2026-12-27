import assert from "node:assert/strict";
import {
  checkGuild,
  isEnabled,
  isLevellingEnabled,
  missingEnv,
  missingFiles,
} from "./features.ts";

Deno.test("missingEnv: unset, empty and blank variables are missing", () => {
  Deno.env.set("FEATURES_TEST_SET", "x");
  Deno.env.set("FEATURES_TEST_EMPTY", "");
  Deno.env.set("FEATURES_TEST_BLANK", " ");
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

Deno.test("missingFiles: only existing files are not missing", () => {
  assert.deepEqual(missingFiles("deno.json", "missing.json", "commands"), [
    "missing.json",
    "commands",
  ]);
});

Deno.test("isEnabled: only if no settings are missing", () => {
  assert.equal(isEnabled({}), true);
  assert.equal(isEnabled({ missingConfig: () => [] }), true);
  assert.equal(isEnabled({ missingConfig: () => ["X"] }), false);
});

Deno.test("isLevellingEnabled: only for true", () => {
  const previous = Deno.env.get("USE_LEVELLING");
  try {
    for (
      const [value, expected] of [["true", true], ["TRUE", true], [
        "false",
        false,
      ], ["", false]] as const
    ) {
      Deno.env.set("USE_LEVELLING", value);
      assert.equal(isLevellingEnabled(), expected);
    }
  } finally {
    if (previous == undefined) Deno.env.delete("USE_LEVELLING");
    else Deno.env.set("USE_LEVELLING", previous);
  }
});

Deno.test("checkGuild: the bot must be on the configured server", () => {
  assert.equal(checkGuild("1", ["1", "2"]), null);
  assert.match(checkGuild("3", ["1", "2"])!, /not on the server 3/);
  assert.match(checkGuild("", ["1"])!, /not set/);
  assert.match(checkGuild(undefined, ["1"])!, /not set/);
});
