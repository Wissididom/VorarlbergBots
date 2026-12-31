import { DateTime } from "luxon";
import { fetchMember, getTimezone } from "../utils.js";
import { isBirthdayOn } from "../birthday.js";
import {
  Client,
  Collection,
  GuildMember,
  type RoleResolvable,
} from "discord.js";
import Database from "../database/sqlite.js";
import { missingEnv, missingTimezone } from "../features.js";

function getMembersArray(map: Collection<string, GuildMember>): GuildMember[] {
  return Array.from(map.values());
}

async function giveRole(member: GuildMember, role: RoleResolvable) {
  try {
    await member.roles.add(role);
  } catch (err) {
    console.warn(`Failed to add role to ${member.id}:`, err);
  }
}

async function removeRole(member: GuildMember, role: RoleResolvable) {
  try {
    await member.roles.remove(role);
  } catch (err) {
    console.warn(`Failed to remove role from ${member.id}:`, err);
  }
}

const exportObj = {
  name: "birthday-role",
  description: "background worker that gives and removes birthday roles",
  cron: "0 0 0 * * *", // Midnight
  missingConfig: () => [
    ...missingEnv("GUILD", "BIRTHDAY_ROLE_ID"),
    ...missingTimezone(),
  ],
  run: async (client: Client, db: Database) => {
    const guildId = process.env.GUILD;
    const roleId = process.env.BIRTHDAY_ROLE_ID;
    const timezone = getTimezone();
    if (!guildId || !roleId || !timezone) return;
    const currentDate = DateTime.now().setZone(timezone);
    const guild = await client.guilds.fetch(guildId);
    const role = await guild.roles.fetch(roleId);
    if (!role) {
      console.warn("Birthday role not found.");
      return;
    }
    // role.members only contains cached members. They are loaded on startup, so
    // this is only needed if that failed. Discord limits how often this works.
    if (guild.members.cache.size < guild.memberCount) {
      try {
        await guild.members.fetch();
      } catch (err) {
        console.warn("Failed to fetch all members:", err);
      }
    }
    const membersWithRole = getMembersArray(role.members);
    const birthdays = await db.getBirthdays();
    for (const birthday of birthdays) {
      if (!isBirthdayOn(birthday, currentDate)) continue;
      const member: GuildMember | null = await fetchMember(
        guild.members,
        birthday.userId,
      );
      if (!member) {
        console.warn("birthday member couldn't be fetched or doesn't exist");
        continue;
      }
      await giveRole(member, roleId);
      const index = membersWithRole.findIndex((m) => m.id === member.id);
      if (index >= 0) membersWithRole.splice(index, 1);
    }
    for (const member of membersWithRole) {
      await removeRole(member, roleId);
    }
  },
};

export default exportObj;
