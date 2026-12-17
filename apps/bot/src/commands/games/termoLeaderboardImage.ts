import {
  getCurrentWordleStreak,
  getWordleLeaderboard,
  getWordleStats,
  getWordleTheme,
} from '@marquinhos/services/wordle/wordleApi';
import {
  buildTermoLeaderboardImage,
  type DailyEntry,
} from '@marquinhos/ui/screens/termo';
import { fetchAvatarBuffer } from '@marquinhos/utils/discord';
import {
  AttachmentBuilder,
  EmbedBuilder,
  type Client,
  type GuildMember,
  type TextChannel,
} from 'discord.js';
import { wordleTimeZone } from './termoDate';
import { collectVerifiedLeaderboard } from './termoLeaderboardMembers';
import { buildTermoWinActionRow } from './termoResponse';

/** Builds a verified daily row. Missing streaks never block the ranking. */
export async function dailyLeaderboardRow(
  entry: Pick<DailyEntry, 'attempts' | 'solved' | 'showcase'>,
  member: GuildMember,
  rank: number,
  showStreak: boolean,
): Promise<DailyEntry> {
  const [avatar, streak] = await Promise.all([
    fetchAvatarBuffer(member),
    showStreak && entry.solved
      ? getCurrentWordleStreak(member.id, member.guild.id).catch(
          () => undefined,
        )
      : undefined,
  ]);
  return {
    rank,
    displayName: member.displayName,
    attempts: entry.attempts,
    solved: entry.solved,
    showcase: entry.showcase,
    avatar,
    streak,
  };
}

export interface DailyLeaderboardImage {
  buffer: Buffer;
  groupStreak: number;
}

// Shared by sendTermoLeaderboard (the once-daily final ranking, posted right
// before the word rotates) and broadcastTermoStats (the every-2-hours
// "Status do Termo" broadcast) — both show today's Wordle standings as the
// same retro leaderboard card, just under different embeds/titles.
export async function buildDailyLeaderboardAttachment(
  client: Client<true>,
  guildId: string,
  wordDate?: string,
): Promise<DailyLeaderboardImage | null> {
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null;
  const { entries: verified, groupStreak } = await collectVerifiedLeaderboard(
    (offset) =>
      offset === 0
        ? getWordleLeaderboard(guildId, 'daily', wordDate)
        : getWordleLeaderboard(guildId, 'daily', wordDate, offset),
    (user) => guild.members.fetch({ user }),
  );
  if (verified.length === 0) return null;

  const currentDay =
    !wordDate ||
    wordDate ===
      new Intl.DateTimeFormat('sv-SE', { timeZone: wordleTimeZone() }).format(
        new Date(),
      );
  const entries = await Promise.all(
    verified.map(({ entry, member }, i) =>
      dailyLeaderboardRow(entry, member, i + 1, currentDay),
    ),
  );

  const appearance = await getWordleTheme(guildId);
  const buffer = await buildTermoLeaderboardImage(
    entries,
    'daily',
    groupStreak,
    { appearance },
  );
  return { buffer, groupStreak };
}

// Shared by the automatic every-2-hours "Status do Termo" broadcast
// (ready.ts) and the on-demand `/admin termo status` command — both post the
// same message (leaderboard image + "Jogar na atividade" button) to the
// guild's configured Termo channel. Never reveals the word itself, only
// today's standings. Returns false (without sending) when there's nothing to
// show yet for the day.
export async function sendTermoStatusBroadcast(
  client: Client<true>,
  guildId: string,
  channel: TextChannel,
): Promise<boolean> {
  const leaderboard = await buildDailyLeaderboardAttachment(client, guildId);
  if (!leaderboard) return false;

  const attachment = new AttachmentBuilder(leaderboard.buffer, {
    name: 'termo-status.png',
  });

  const embed = new EmbedBuilder()
    .setTitle('Status do Termo')
    .setColor(0x588157)
    .setImage('attachment://termo-status.png');

  const statsRes = await getWordleStats(guildId);
  const wordDate = statsRes.data.wordDate;
  if (wordDate) {
    embed.setFooter({ text: wordDate.split('-').reverse().join('/') });
  }

  await channel.send({
    embeds: [embed],
    files: [attachment],
    components: [buildTermoWinActionRow()],
  });
  return true;
}
