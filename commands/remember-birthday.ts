import {
  EmbedBuilder,
  type Interaction,
  SlashCommandBuilder,
} from "discord.js";
import { DateTime } from "luxon";
import {
  formatBirthday,
  isValidBirthday,
  MIN_BIRTH_YEAR,
} from "../birthday.ts";
import Database from "../database/sqlite.ts";
import { getTimezone } from "../utils.ts";

const exportObj = {
  name: "remember-birthday",
  description: "Speichert deinen Geburtstag im Bot",
  permissions: [],
  registerObject: () =>
    new SlashCommandBuilder()
      .setName(exportObj.name)
      .setDescription(exportObj.description)
      .addIntegerOption((option) =>
        option
          .setName("day")
          .setDescription("Der Geburtstag (1-31)")
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(31),
      )
      .addIntegerOption((option) =>
        option
          .setName("month")
          .setDescription("Der Geburtsmonat (1-12)")
          .setRequired(true)
          .setMinValue(1)
          .setMaxValue(12),
      )
      .addIntegerOption((option) =>
        option
          .setName("year")
          .setDescription("Das Geburtsjahr (vierstellig)")
          .setRequired(false)
          .setMinValue(MIN_BIRTH_YEAR),
      ),
  runInteraction: async (interaction: Interaction, db: Database) => {
    if (interaction.guild?.available && interaction.isChatInputCommand()) {
      await interaction.deferReply();
      const user = interaction.user;
      const birthday = {
        day: interaction.options.getInteger("day", true),
        month: interaction.options.getInteger("month", true),
        year: interaction.options.getInteger("year"),
      };
      const date = `\`${formatBirthday(birthday)}\``;
      let reply: string;
      if (isValidBirthday(birthday, DateTime.now().setZone(getTimezone()))) {
        db.setBirthday(user.id, birthday.year, birthday.month, birthday.day);
        reply = `<@${user.id}>'s Geburtstag (${date}) erfolgreich gespeichert!`;
      } else {
        reply = `${date} ist kein gültiges Geburtsdatum!`;
      }
      await interaction.editReply({
        embeds: [new EmbedBuilder().setDescription(reply)],
        allowedMentions: { parse: [] }, // Prevent pings of other people
      });
    }
  },
};

export default exportObj;
