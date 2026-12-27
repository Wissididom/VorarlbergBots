import { getTimezone } from "./utils.ts";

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
  return names.filter((name) => !Deno.env.get(name)?.trim());
}

/** The given files that don't exist in the working directory. */
export function missingFiles(...paths: string[]): string[] {
  return paths.filter((path) => {
    try {
      return !Deno.statSync(path).isFile;
    } catch (err) {
      if (err instanceof Deno.errors.NotFound) return true;
      throw err;
    }
  });
}

export function missingTimezone(): string[] {
  return getTimezone() ? [] : ["TIMEZONE"];
}

export function isLevellingEnabled(): boolean {
  return Deno.env.get("USE_LEVELLING")?.trim().toLowerCase() == "true";
}

export function missingLevelling(): string[] {
  return isLevellingEnabled() ? [] : ["USE_LEVELLING=true"];
}
