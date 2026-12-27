import { Events } from "discord.js";

export default {
  loggingChannel: "1234567890",
  ignoredChannels: [],
  ignoredRoles: ["1234567890"],
  ignoredMemberRoles: [],
  events: [
    {
      name: Events.MessageDelete, // Message Delete
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.MessageBulkDelete, // Multiple messages deleted at once, e.g. with /clear
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.MessageUpdate, // Message Edit
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildMemberAdd, // Join
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildMemberRemove, // Leave, Kick
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildMemberUpdate, // Roles, Timeout, Nickname etc.
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildBanAdd, // Ban
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildBanRemove, // Unban
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildRoleCreate, // Role Create
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildRoleDelete, // Role Delete
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildRoleUpdate, // Role Update
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.ChannelCreate, // Channel Create
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.ChannelUpdate, // Channel Update
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.ChannelDelete, // Channel Delete
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildEmojiCreate, // Emoji Create
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildEmojiDelete, // Emoji Delete
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.GuildEmojiUpdate, // Emoji Update
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.UserUpdate, // User Update
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
    {
      name: Events.VoiceStateUpdate, // Voice Channel Join, Voice Channel Leave, Voice Channel Move
      channel: null,
      ignoredChannels: [],
      ignoredRoles: [],
      ignoredMemberRoles: [],
    },
  ],
};
