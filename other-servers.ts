import type { Guild } from "discord.js";

/**
 * Leaves `guild` if it isn't the configured server (GUILD), because an
 * instance is meant for exactly one. At startup, only call this after
 * `checkGuild`: if the bot isn't on the configured server, GUILD is probably
 * wrong and the bot must not leave the server it belongs to.
 */
export async function leaveOtherServer(guild: Guild): Promise<void> {
  const guildId = process.env.GUILD?.trim();
  if (!guildId || guild.id == guildId) return;
  const server = `${guild.name} (${guild.id})`;
  try {
    await guild.leave();
    console.warn(`Left the server ${server}, because it isn't GUILD.`);
  } catch (err) {
    console.error(`Failed to leave the server ${server}:`, err);
  }
}
