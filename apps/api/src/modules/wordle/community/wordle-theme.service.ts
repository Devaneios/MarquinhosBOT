import type { WordleTheme } from '@marquinhos/contracts/wordle';
import type { Db } from '@marquinhos/database/client';
import { wordleGuildThemes } from '@marquinhos/database/schema';
import { Inject, Injectable } from '@nestjs/common';
import { DB } from 'database/database.tokens';
import { eq } from 'drizzle-orm';

@Injectable()
export class WordleThemeService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Guilds without a saved preference use the original appearance. */
  async get(guildId: string): Promise<WordleTheme> {
    const [row] = await this.db
      .select()
      .from(wordleGuildThemes)
      .where(eq(wordleGuildThemes.guild_id, guildId));
    return row?.theme ?? 'default';
  }

  /** Replaces the guild-wide theme; callers must authorize the change. */
  async set(guildId: string, theme: WordleTheme): Promise<WordleTheme> {
    await this.db
      .insert(wordleGuildThemes)
      .values({ guild_id: guildId, theme })
      .onConflictDoUpdate({
        target: wordleGuildThemes.guild_id,
        set: { theme },
      });
    return theme;
  }
}
