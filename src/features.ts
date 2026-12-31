import { statSync } from "node:fs";
import { getTimezone, isNotFound } from "./utils.js";

// Every instance runs the same code. A feature is only active if everything
// it needs is configured: its commands are registered and its background
// workers scheduled only if `missingConfig` returns an empty list.

/** Anything that is only available if its feature is configured. */
export type Configurable = {
  /** Names of missing settings. Always available if undefined. */
  missingConfig?: () => string[];
};

export function isEnabled(feature: Configurable): boolean {
  return (feature.missingConfig?.() ?? []).length == 0;
}

/** The given environment variables that are unset or empty. */
export function missingEnv(...names: string[]): string[] {
  return names.filter((name) => !process.env[name]?.trim());
}

/** The given files that don't exist in the working directory. */
export function missingFiles(...paths: string[]): string[] {
  return paths.filter((path) => {
    try {
      return !statSync(path).isFile();
    } catch (err) {
      if (isNotFound(err)) return true;
      throw err;
    }
  });
}

export function missingTimezone(): string[] {
  return getTimezone() ? [] : ["TIMEZONE"];
}

export function isLevellingEnabled(): boolean {
  return process.env.USE_LEVELLING?.trim().toLowerCase() == "true";
}

/**
 * Exit code for a wrong configuration (EX_CONFIG). The systemd unit doesn't
 * restart the bot in this case, because that wouldn't change anything.
 */
export const EXIT_CONFIG = 78;

/**
 * Checks that the bot is on the server of its instance, to catch a token or
 * GUILD of another instance. Returns an error message or null.
 */
export function checkGuild(
  guildId: string | undefined,
  joinedGuildIds: string[],
): string | null {
  if (!guildId?.trim()) return "GUILD is not set.";
  if (!joinedGuildIds.includes(guildId)) {
    return `The bot is not on the server ${guildId} (GUILD). Do DISCORD_TOKEN and GUILD belong to the same instance?`;
  }
  return null;
}

export function missingLevelling(): string[] {
  return isLevellingEnabled() ? [] : ["USE_LEVELLING=true"];
}
