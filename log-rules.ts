export type IgnoreLists = {
  /** Channels, or categories including their channels. */
  ignoredChannels?: string[];
  /** Roles an event is about, e.g. a created role or one given to a member. */
  ignoredRoles?: string[];
  /** Members with one of these roles aren't logged, e.g. their messages. */
  ignoredMemberRoles?: string[];
};

export type LogConfig = IgnoreLists & {
  loggingChannel: string;
  events: (IgnoreLists & { name: string; channel?: string | null })[];
};

/** What an event is about. */
export type EventIds = {
  channelIds?: (string | null | undefined)[];
  roleIds?: (string | null | undefined)[];
  memberRoleIds?: (string | null | undefined)[];
};

/**
 * Whether one of the IDs is ignored, either for all events or for this one.
 */
export function matchesIgnoreLists(
  config: LogConfig,
  eventName: string,
  ids: EventIds,
): boolean {
  const event = config.events.find((e) => e.name == eventName);
  const matches = (
    list: keyof IgnoreLists,
    candidates: (string | null | undefined)[] = [],
  ) => {
    const ignored = [...(config[list] ?? []), ...(event?.[list] ?? [])];
    return candidates.some((id) => id != null && ignored.includes(id));
  };
  return (
    matches("ignoredChannels", ids.channelIds) ||
    matches("ignoredRoles", ids.roleIds) ||
    matches("ignoredMemberRoles", ids.memberRoleIds)
  );
}

type ChannelLike = {
  id: string;
  parentId?: string | null;
  parent?: { parentId?: string | null } | null;
};

/** The channel, its category and, for threads, the channel they are in. */
export function channelIdsOf(channel: ChannelLike | null | undefined) {
  return [channel?.id, channel?.parentId, channel?.parent?.parentId];
}

/** The IDs of a member's roles, empty if the member is unknown. */
export function roleIdsOf(
  member: { roles: { cache: Map<string, unknown> } } | null | undefined,
): string[] {
  return [...(member?.roles.cache.keys() ?? [])];
}

/**
 * Whether a timeout was added (or changed) or removed. An expired timeout
 * keeps its timestamp until the next one, so it doesn't count as active.
 */
export function timeoutChange(
  oldUntil: number | null,
  newUntil: number | null,
  now = Date.now(),
): "added" | "removed" | null {
  const wasActive = (oldUntil ?? 0) > now;
  const isActive = (newUntil ?? 0) > now;
  if (isActive) return oldUntil == newUntil ? null : "added";
  return wasActive ? "removed" : null;
}

/** Shortens text that would exceed a limit of Discord. */
export function truncate(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}
