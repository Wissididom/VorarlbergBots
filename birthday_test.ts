import assert from "node:assert/strict";
import { DateTime } from "luxon";
import {
  ageInYear,
  celebrationDate,
  formatBirthday,
  formatBirthdayMessage,
  getUpcomingBirthdays,
  isBirthdayOn,
  isValidBirthday,
} from "./birthday.ts";

const zone = "Europe/Berlin";
const at = (iso: string) => DateTime.fromISO(iso, { zone });
const leapDay = { year: 2000, month: 2, day: 29 };

Deno.test("celebrationDate: normal date", () => {
  assert.equal(
    celebrationDate({ year: null, month: 5, day: 6 }, 2026, zone).toISODate(),
    "2026-05-06",
  );
});

Deno.test("celebrationDate: Feb 29 is Mar 1 in non-leap years", () => {
  assert.equal(celebrationDate(leapDay, 2026, zone).toISODate(), "2026-03-01");
  assert.equal(celebrationDate(leapDay, 2028, zone).toISODate(), "2028-02-29");
});

Deno.test("isBirthdayOn: matches day regardless of time", () => {
  const b = { year: null, month: 12, day: 16 };
  assert.equal(isBirthdayOn(b, at("2026-12-16T00:00")), true);
  assert.equal(isBirthdayOn(b, at("2026-12-16T23:59")), true);
  assert.equal(isBirthdayOn(b, at("2026-12-17T00:00")), false);
});

Deno.test("isBirthdayOn: Feb 29 celebrated exactly once per year", () => {
  // Non-leap year: Mar 1 only.
  assert.equal(isBirthdayOn(leapDay, at("2026-02-28T12:00")), false);
  assert.equal(isBirthdayOn(leapDay, at("2026-03-01T12:00")), true);
  // Leap year: Feb 29 only, not again on Mar 1.
  assert.equal(isBirthdayOn(leapDay, at("2028-02-29T12:00")), true);
  assert.equal(isBirthdayOn(leapDay, at("2028-03-01T12:00")), false);
});

Deno.test("isBirthdayOn: uses the given timezone", () => {
  // 23:30 UTC on Dec 15 is already Dec 16 in Berlin.
  const now = DateTime.fromISO("2026-12-15T23:30", { zone: "UTC" }).setZone(
    zone,
  );
  assert.equal(isBirthdayOn({ year: null, month: 12, day: 16 }, now), true);
});

Deno.test("ageInYear", () => {
  assert.equal(ageInYear({ year: 2000, month: 5, day: 6 }, 2026), 26);
  assert.equal(ageInYear({ year: null, month: 5, day: 6 }, 2026), null);
});

Deno.test("getUpcomingBirthdays: today counts as upcoming", () => {
  const groups = getUpcomingBirthdays(
    [{ year: 2000, month: 12, day: 16 }],
    at("2026-12-16T18:00"),
  );
  assert.equal(groups[0].date.toISODate(), "2026-12-16");
  assert.equal(groups[0].birthdays[0].age, 26);
});

Deno.test("getUpcomingBirthdays: past dates move to next year", () => {
  const groups = getUpcomingBirthdays(
    [{ year: 2000, month: 5, day: 6 }],
    at("2026-12-16T18:00"),
  );
  assert.equal(groups[0].date.toISODate(), "2027-05-06");
  assert.equal(groups[0].birthdays[0].age, 27);
});

Deno.test("getUpcomingBirthdays: Feb 29 in non-leap year", () => {
  const groups = getUpcomingBirthdays([leapDay], at("2026-12-16T18:00"));
  assert.equal(groups[0].date.toISODate(), "2027-03-01");
  assert.equal(groups[0].birthdays[0].age, 27);
});

Deno.test("getUpcomingBirthdays: groups same day and sorts by date", () => {
  const a = { year: null, month: 1, day: 5, userId: "a" };
  const b = { year: 1990, month: 12, day: 20, userId: "b" };
  const c = { year: null, month: 1, day: 5, userId: "c" };
  const groups = getUpcomingBirthdays([a, b, c], at("2026-12-16T18:00"));
  assert.deepEqual(
    groups.map((g) => [
      g.date.toISODate(),
      g.birthdays.map((x) => x.birthday.userId),
    ]),
    [["2026-12-20", ["b"]], ["2027-01-05", ["a", "c"]]],
  );
});

Deno.test("isValidBirthday: only existing dates that aren't in the future", () => {
  const now = at("2026-12-27T12:00");
  const valid = (day: number, month: number, year: number | null) =>
    isValidBirthday({ day, month, year }, now);
  assert.equal(valid(1, 1, 2000), true);
  assert.equal(valid(29, 2, 2000), true);
  assert.equal(valid(29, 2, null), true);
  assert.equal(valid(27, 12, 2026), true);
  assert.equal(valid(29, 2, 2001), false);
  assert.equal(valid(31, 2, null), false);
  assert.equal(valid(1, 13, null), false);
  assert.equal(valid(0, 1, null), false);
  assert.equal(valid(28, 12, 2026), false);
  assert.equal(valid(1, 1, 99), false);
});

Deno.test("invalid dates in old entries are never celebrated", () => {
  const invalid = { year: null, month: 99, day: 99 };
  assert.equal(isBirthdayOn(invalid, at("2027-03-01")), false);
  assert.deepEqual(getUpcomingBirthdays([invalid], at("2027-01-01")), []);
});

Deno.test("formatBirthday: pads and marks unknown years", () => {
  assert.equal(formatBirthday({ year: 1990, month: 2, day: 5 }), "05.02.1990");
  assert.equal(
    formatBirthday({ year: null, month: 12, day: 24 }),
    "24.12.????",
  );
});

Deno.test("formatBirthdayMessage: replaces every placeholder", () => {
  assert.equal(
    formatBirthdayMessage("<mention>\\n<age>\\n<mention> <age>", "1", 30),
    "<@1>\n30\n<@1> 30",
  );
});
