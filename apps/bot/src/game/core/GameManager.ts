import { expireSessionMessage } from '@marquinhos/lib/gameLifecycle';
import { postGameResult } from '@marquinhos/services/gamificationApi';
import { reportError } from '@marquinhos/utils/errorHandling';
import { logger } from '@marquinhos/utils/logger';
import { randomUUID } from 'crypto';
import { Collection, Message } from 'discord.js';
import {
  BaseGame,
  GAME_CONFIGS,
  GAME_COOLDOWNS,
  GameResult,
  GameSession,
  GameState,
  GameType,
} from './GameTypes';

export interface GameDebugInfo {
  activeSessions: number;
  gameInstances: number;
  playersWithCooldowns: number;
  sessions: {
    id: string;
    type: GameType;
    state: GameState;
    players: number;
    guild: string;
    channel: string;
  }[];
}

export class GameManager {
  private static instance: GameManager;
  private activeSessions: Collection<string, GameSession> = new Collection();
  private playerCooldowns: Collection<string, Map<GameType, number>> =
    new Collection();
  private gameInstances: Collection<string, BaseGame<unknown>> =
    new Collection();
  private cleanupInterval: ReturnType<typeof setInterval>;
  /** Sessions currently being processed — prevents concurrent actions (P0 fix) */
  private processingSessionIds: Set<string> = new Set();

  private constructor() {
    // Store handle so the interval can be cancelled (e.g., in tests)
    this.cleanupInterval = setInterval(
      () => this.cleanupExpiredSessions(),
      60000,
    );
  }

  public static getInstance(): GameManager {
    if (!GameManager.instance) {
      GameManager.instance = new GameManager();
    }
    return GameManager.instance;
  }

  /** Clears cleanup interval and disposes active game instances. Call from shutdown hook. */
  public destroy(): void {
    for (const instance of this.gameInstances.values()) {
      instance.dispose?.();
    }
    clearInterval(this.cleanupInterval);
  }

  public createSession(
    gameType: GameType,
    guildId: string,
    channelId: string,
    hostId: string,
    options?: Record<string, unknown>,
  ): GameSession {
    const config = { ...GAME_CONFIGS[gameType], options };
    const sessionId = randomUUID();

    const session: GameSession = {
      id: sessionId,
      type: gameType,
      guildId,
      channelId,
      hostId,
      players: [],
      state: GameState.WAITING,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + (config.timeLimit || 300) * 1000),
      config,
      data: {},
      round: 1,
    };

    this.activeSessions.set(sessionId, session);
    return session;
  }

  public getSession(sessionId: string): GameSession | undefined {
    return this.activeSessions.get(sessionId);
  }

  public getSessionByChannel(channelId: string): GameSession | undefined {
    return this.activeSessions.find(
      (session) => session.channelId === channelId,
    );
  }

  public getPlayerSession(
    userId: string,
    guildId: string,
  ): GameSession | undefined {
    return this.activeSessions.find(
      (session) =>
        session.guildId === guildId &&
        session.players.some((player) => player.userId === userId),
    );
  }

  /**
   * Acquires a processing lock for the session.
   * Returns true if the lock was acquired, false if already processing.
   */
  public acquireSessionLock(sessionId: string): boolean {
    if (this.processingSessionIds.has(sessionId)) return false;
    this.processingSessionIds.add(sessionId);
    return true;
  }

  /** Releases the processing lock for the session. */
  public releaseSessionLock(sessionId: string): void {
    this.processingSessionIds.delete(sessionId);
  }

  public endSession(sessionId: string): boolean {
    const session = this.activeSessions.get(sessionId);
    if (!session) return false;

    session.state = GameState.FINISHED;
    this.gameInstances.get(sessionId)?.dispose?.();
    this.activeSessions.delete(sessionId);
    this.gameInstances.delete(sessionId);
    this.processingSessionIds.delete(sessionId);

    return true;
  }

  public async endSessionWithResult(
    sessionId: string,
    result: GameResult,
  ): Promise<void> {
    const session = this.activeSessions.get(sessionId);
    if (!session) return;

    const results = [
      ...result.winners.map((userId, idx) => ({ userId, position: idx + 1 })),
      ...result.losers.map((userId, idx) => ({
        userId,
        position: result.winners.length + idx + 1,
      })),
    ];

    // Delete session BEFORE the API call to prevent double-finish (P0 fix).
    // A second button press while the API call is in-flight will find no session.
    this.endSession(sessionId);

    try {
      await postGameResult({
        sessionId,
        guildId: session.guildId,
        gameType: session.type,
        durationMs: result.duration,
        results,
      });
    } catch (error) {
      logger.error(`Failed to post game result: ${error}`);
      reportError(error, {
        origin: 'GameManager.postGameResult',
        logLevel: 'warn',
      });
    }
  }

  public registerGameInstance(
    sessionId: string,
    gameInstance: BaseGame<unknown>,
  ): void {
    this.gameInstances.set(sessionId, gameInstance);
  }

  public attachMessage(sessionId: string, message: Message): void {
    const session = this.activeSessions.get(sessionId);
    if (session) session.message = message;
  }

  public getGameInstance(sessionId: string): BaseGame<unknown> | undefined {
    return this.gameInstances.get(sessionId);
  }

  public canUserPlay(userId: string, gameType: GameType): boolean {
    const userCooldowns = this.playerCooldowns.get(userId);
    if (!userCooldowns) return true;

    const lastPlayed = userCooldowns.get(gameType);
    if (!lastPlayed) return true;

    const cooldownTime = GAME_COOLDOWNS[gameType] * 1000;
    return Date.now() - lastPlayed >= cooldownTime;
  }

  public setUserCooldown(userId: string, gameType: GameType): void {
    let userCooldowns = this.playerCooldowns.get(userId);
    if (!userCooldowns) {
      userCooldowns = new Map();
      this.playerCooldowns.set(userId, userCooldowns);
    }

    userCooldowns.set(gameType, Date.now());
  }

  public getUserCooldownRemaining(userId: string, gameType: GameType): number {
    const userCooldowns = this.playerCooldowns.get(userId);
    if (!userCooldowns) return 0;

    const lastPlayed = userCooldowns.get(gameType);
    if (!lastPlayed) return 0;

    const cooldownTime = GAME_COOLDOWNS[gameType] * 1000;
    const remaining = cooldownTime - (Date.now() - lastPlayed);

    return Math.max(0, Math.ceil(remaining / 1000));
  }

  public getActiveSessionsCount(): number {
    return this.activeSessions.size;
  }

  public getActiveSessionsByGuild(guildId: string): GameSession[] {
    return [
      ...this.activeSessions
        .filter((session) => session.guildId === guildId)
        .values(),
    ];
  }

  public getSessionStats(sessionId: string): Record<string, unknown> | null {
    const session = this.getSession(sessionId);
    if (!session) return null;

    return {
      id: session.id,
      type: session.type,
      state: session.state,
      players: session.players.length,
      duration: Date.now() - session.startedAt.getTime(),
      round: session.round,
    };
  }

  private cleanupExpiredSessions(): void {
    const now = new Date();
    const expiredSessions = this.activeSessions.filter(
      (session) =>
        session.expiresAt < now || session.state === GameState.FINISHED,
    );

    expiredSessions.forEach((session) => {
      // Sessions that already finished normally were removed from
      // activeSessions synchronously by endSessionWithResult() before this
      // sweep ever runs, so this branch only catches genuinely abandoned
      // sessions — those get their message marked as expired.
      const wasNaturalTimeout =
        session.expiresAt < now && session.state !== GameState.FINISHED;
      this.endSession(session.id);
      if (wasNaturalTimeout) {
        expireSessionMessage(session).catch((error) =>
          logger.error(
            `Failed to mark expired session message ${session.id}: ${error}`,
          ),
        );
      }
    });

    // Also cleanup old cooldowns (older than 24 hours)
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    this.playerCooldowns.forEach((userCooldowns, userId) => {
      userCooldowns.forEach((timestamp, gameType) => {
        if (timestamp < oneDayAgo) {
          userCooldowns.delete(gameType);
        }
      });

      if (userCooldowns.size === 0) {
        this.playerCooldowns.delete(userId);
      }
    });
  }

  public forceCleanup(): void {
    this.cleanupExpiredSessions();
  }

  // Debug methods
  public debugInfo(): GameDebugInfo {
    return {
      activeSessions: this.activeSessions.size,
      gameInstances: this.gameInstances.size,
      playersWithCooldowns: this.playerCooldowns.size,
      sessions: this.activeSessions.map((s) => ({
        id: s.id,
        type: s.type,
        state: s.state,
        players: s.players.length,
        guild: s.guildId,
        channel: s.channelId,
      })),
    };
  }
}
