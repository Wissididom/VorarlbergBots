import { DateTime } from "luxon";
import type { Birthday } from "./database/sqlite.ts";

type BirthDate = Pick<Birthday, "year" | "month" | "day">;

/** Earliest accepted year of birth. */
export const MIN_BIRTH_YEAR = 1900;

/** Whether the day exists; Feb 29 does if the year is unknown. */
function isCalendarDate({ year, month, day }: BirthDate): boolean {
  return DateTime.fromObject({ year: year ?? 2000, month, day }).isValid;
}

/** Whether a birthday can be saved: an existing date that isn't in the future. */
export function isValidBirthday(birthday: BirthDate, now: DateTime): boolean {
  if (!isCalendarDate(birthday)) return false;
  const { year, month, day } = birthday;
  if (year == null) return true;
  return (
    year >= MIN_BIRTH_YEAR &&
    DateTime.fromObject({ year, month, day }, { zone: now.zone }) <= now
  );
}

/** Birthday like "05.12.1990", or "05.12.????" if the year is unknown. */
export function formatBirthday({ year, month, day }: BirthDate): string {
  const pad = (value: number) => value.toString().padStart(2, "0");
  return `${pad(day)}.${pad(month)}.${year ?? "????"}`;
}

/** Fills the placeholders <mention> and <age> and line breaks (\\n). */
export function formatBirthdayMessage(
  template: string,
  userId: string,
  age: number | null,
): string {
  return template
    .replaceAll("<mention>", `<@${userId}>`)
    .replaceAll("<age>", age?.toString() ?? "")
    .replaceAll("\\n", "\n");
}

/**
 * The date on which a birthday is celebrated in the given year. Feb 29
 * birthdays are celebrated on Mar 1 in non-leap years.
 */
export function celebrationDate(
  birthday: BirthDate,
  year: number,
  zone: string,
): DateTime {
  const date = DateTime.fromObject(
    { year, month: birthday.month, day: birthday.day },
    { zone },
  );
  if (date.isValid) return date;
  return DateTime.fromObject({ year, month: 3, day: 1 }, { zone });
}

/** Whether the birthday is celebrated on the day of `now`. */
export function isBirthdayOn(birthday: BirthDate, now: DateTime): boolean {
  if (!isCalendarDate({ ...birthday, year: null })) return false;
  return celebrationDate(birthday, now.year, now.zoneName!).hasSame(now, "day");
}

/** Age reached on the birthday celebrated in `year`, or null if unknown. */
export function ageInYear(birthday: BirthDate, year: number): number | null {
  return birthday.year == null ? null : year - birthday.year;
}

export type UpcomingBirthdayGroup<T extends BirthDate> = {
  date: DateTime;
  birthdays: { birthday: T; age: number | null }[];
};

/**
 * Groups birthdays by their next celebration date (today included) and sorts
 * the groups by date.
 */
export function getUpcomingBirthdays<T extends BirthDate>(
  birthdays: T[],
  now: DateTime,
): UpcomingBirthdayGroup<T>[] {
  const today = now.startOf("day");
  const zone = now.zoneName!;
  const groups = new Map<string, UpcomingBirthdayGroup<T>>();
  for (const birthday of birthdays) {
    // Dates weren't validated in the past, so ignore invalid ones.
    if (!isCalendarDate({ ...birthday, year: null })) continue;
    let date = celebrationDate(birthday, today.year, zone);
    if (date < today) date = celebrationDate(birthday, today.year + 1, zone);
    const key = date.toISODate()!;
    if (!groups.has(key)) groups.set(key, { date, birthdays: [] });
    groups.get(key)!.birthdays.push({
      birthday,
      age: ageInYear(birthday, date.year),
    });
  }
  return [...groups.values()].sort(
    (a, b) => a.date.toMillis() - b.date.toMillis(),
  );
}
