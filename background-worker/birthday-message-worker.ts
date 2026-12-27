import { DateTime } from "luxon";
import { fetchMember, getTimezone } from "../utils.ts";
import { ageInYear, formatBirthdayMessage, isBirthdayOn } from "../birthday.ts";
import { Client, GuildMember } from "discord.js";
import Database from "../database/sqlite.ts";
import { missingEnv, missingTimezone } from "../features.ts";

/**
 * Sends the birthday message to BIRTHDAY_WISHING_CHANNEL, or to the user if
 * that is "DM".
 */
export async function sendBirthdayMessage(
  client: Client,
  userId: string,
  age: number | null,
) {
  const template = Deno.env.get(
    age == null
      ? "BIRTHDAY_WISHING_MESSAGE"
      : "BIRTHDAY_WISHING_MESSAGE_WITH_AGE",
  );
  if (!template) {
    console.warn("Missing birthday message template");
    return;
  }
  const channelId = Deno.env.get("BIRTHDAY_WISHING_CHANNEL")!.trim();
  const target = channelId.toUpperCase() == "DM"
    ? await client.users.fetch(userId)
    : await client.channels.fetch(channelId);
  if (!target || !("send" in target)) {
    console.error(`Can't send birthday messages to channel ${channelId}`);
    return;
  }
  const ping = Deno.env.get("BIRTHDAY_PING")?.trim().toLowerCase() == "true";
  await target.send({
    content: formatBirthdayMessage(template, userId, age),
    allowedMentions: ping ? { users: [userId] } : { parse: [] },
  });
}

const exportObj = {
  name: "birthday-message",
  description: "background worker that sends birthday wishing messages",
  cron: `0 0 ${Deno.env.get("BIRTHDAY_WISHING_HOUR")} * * *`,
  missingConfig: () => [
    ...missingEnv("GUILD", "BIRTHDAY_WISHING_CHANNEL", "BIRTHDAY_WISHING_HOUR"),
    ...missingTimezone(),
  ],
  run: async (client: Client, db: Database) => {
    const guildId = Deno.env.get("GUILD");
    const timezone = getTimezone();
    if (!guildId || !timezone) return;
    const currentDate = DateTime.now().setZone(timezone);
    const guild = await client.guilds.fetch(guildId);
    const birthdays = await db.getBirthdays();
    for (const birthday of birthdays) {
      if (!isBirthdayOn(birthday, currentDate)) continue;
      const member: GuildMember | null = await fetchMember(
        guild.members,
        birthday.userId,
      );
      if (!member) {
        console.log(`User ${birthday.userId} couldn't be found on server`);
        continue;
      }
      // One failed message, e.g. because of closed DMs, shouldn't stop the others.
      try {
        await sendBirthdayMessage(
          client,
          birthday.userId,
          ageInYear(birthday, currentDate.year),
        );
      } catch (err) {
        console.error(
          `Failed to send birthday message for ${birthday.userId}:`,
          err,
        );
      }
    }
  },
};

export default exportObj;
