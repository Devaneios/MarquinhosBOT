import { GAME_REGISTRY } from '@/games/registry';
import { fetchWsSessionToken } from '@/games/shared/session/gameSession';
import { GameEmblem } from '@/games/shared/shell/GameEmblem';
import { MenuAction } from '@/games/shared/shell/menu/MenuAction';
import { MenuPanel } from '@/games/shared/shell/menu/MenuPanel';
import { MenuScreen } from '@/games/shared/shell/menu/MenuScreen';
import { isAuthError } from '@/platform/api/http';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { getParticipantDisplayNames } from '@/platform/discord/participants';
import { useRichPresence } from '@/platform/discord/useRichPresence';
import { devwarn } from '@/shared/logging/devlog';
import {
  isPrivateCasino,
  type GameId,
} from '@marquinhos/contracts/activity/gameId';
import {
  CARD_RULESETS,
  DEFAULT_CARD_RULESET,
  type CardRulesetId,
} from '@marquinhos/contracts/activity/games/cards';
import { isQueueEligible } from '@marquinhos/contracts/activity/room';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRoom,
  getAvailableRooms,
  type RoomListing,
} from '../api/roomApi';

const CARD_RULESET_LABEL_KEYS: Record<CardRulesetId, string> = {
  truco: 'cards:modeTrucoLabel',
  'truco-1v1': 'cards:modeTruco1v1Label',
};

export interface RoomReadyInfo {
  roomId: string;
  token: string;
  roomKey: string;
  game: GameId;
  queueEnabled: boolean;
}

export interface RoomLobbyScreenProps {
  identity: DiscordIdentity;
  preselectedGame?: GameId;
  preselectedRuleset?: string;
  onRoomReady: (room: RoomReadyInfo) => void;
  onAuthInvalid?: () => void;
  onBack: () => void;
}

export function RoomLobbyScreen({
  identity,
  preselectedGame,
  preselectedRuleset,
  onRoomReady,
  onAuthInvalid,
  onBack,
}: RoomLobbyScreenProps) {
  const { t } = useTranslation(['common', 'games', 'rooms', 'cards']);
  const [rooms, setRooms] = useState<RoomListing[] | null>(null);
  const [roomsFailed, setRoomsFailed] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<GameId | null>(
    preselectedGame ?? null,
  );
  const [selectedRuleset, setSelectedRuleset] = useState<string | undefined>(
    preselectedRuleset ??
      (preselectedGame === 'cards' ? DEFAULT_CARD_RULESET : undefined),
  );
  const [queueEnabled, setQueueEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  useRichPresence(
    t('rooms:roomPresence'),
    busy
      ? t('rooms:entering')
      : selectedGame && !pickerOpen
        ? t('rooms:preparing', { game: t(`games:${selectedGame}.name`) })
        : pickerOpen
          ? t('rooms:picking')
          : t('rooms:browsing'),
  );
  const [actionRejected, setActionRejected] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAvailableRooms(identity), getParticipantDisplayNames()])
      .then(([roomList, participantNames]) => {
        if (cancelled) return;
        setRooms(roomList);
        setNames(participantNames);
      })
      .catch((error) => {
        if (cancelled) return;
        if (isAuthError(error)) {
          onAuthInvalid?.();
          return;
        }
        devwarn('[rooms] listing failed', error);
        setRoomsFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [identity, onAuthInvalid]);

  async function handleJoin(room: RoomListing) {
    setBusy(true);
    setActionRejected(false);
    try {
      const session = await fetchWsSessionToken({
        game: room.game,
        mode: 'multi',
        identity,
        extra: {
          roomId: room.roomId,
          ...(room.ruleset ? { ruleset: room.ruleset } : {}),
        },
      });
      onRoomReady({
        roomId: room.roomId,
        token: session.token,
        roomKey: session.roomKey,
        game: room.game,
        queueEnabled: room.queueEnabled,
      });
    } catch (error) {
      if (isAuthError(error)) {
        onAuthInvalid?.();
      } else {
        setActionRejected(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate() {
    if (!selectedGame) return;
    setBusy(true);
    setActionRejected(false);
    const effectiveQueue = isQueueEligible(selectedGame) ? queueEnabled : false;
    const effectiveRuleset =
      selectedGame === 'cards'
        ? (selectedRuleset ?? DEFAULT_CARD_RULESET)
        : selectedGame === 'pong'
          ? selectedRuleset
          : undefined;
    try {
      const room = await createRoom({
        game: selectedGame,
        identity,
        queueEnabled: effectiveQueue,
        ...(effectiveRuleset ? { ruleset: effectiveRuleset } : {}),
      });
      onRoomReady({
        roomId: room.roomId,
        token: room.token,
        roomKey: room.roomKey,
        game: selectedGame,
        queueEnabled: effectiveQueue,
      });
    } catch (error) {
      if (isAuthError(error)) {
        onAuthInvalid?.();
      } else {
        setActionRejected(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <MenuScreen
      titleKey="brand"
      titleNs="common"
      headingKey="title"
      headingNs="rooms"
      onBack={onBack}
      backLabel={t('common:backToHub')}
    >
      <div className="grid gap-4 md:grid-cols-[1.1fr_1fr]">
        <MenuPanel
          labelledBy="rooms-open-title"
          className="flex flex-col gap-4 p-5 sm:p-6"
        >
          <div className="flex items-center gap-4">
            <h2
              id="rooms-open-title"
              className="shrink-0 font-pixel text-xs leading-relaxed sm:text-sm"
            >
              {t('rooms:joinRoom')}
            </h2>
            <div
              aria-hidden="true"
              className="h-px flex-1 bg-marquinhos-border"
            />
          </div>

          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {roomsFailed && (
              <p className="text-sm leading-6 text-marquinhos-text-dim">
                {t('rooms:roomsUnavailable')}
              </p>
            )}
            {rooms && rooms.length === 0 && (
              <p className="text-sm leading-6 text-marquinhos-text-dim">
                {t('rooms:noRoomsOpen')}
              </p>
            )}
            {rooms?.map((room) => (
              <button
                key={room.roomId}
                type="button"
                disabled={busy}
                className="flex w-full cursor-pointer flex-col items-start gap-1 rounded-sm border border-marquinhos-border px-4 py-3 text-left text-sm text-marquinhos-text hover:border-marquinhos-accent hover:text-marquinhos-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-marquinhos-accent motion-safe:transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                onClick={() => handleJoin(room)}
              >
                <span className="font-semibold">
                  {t(`games:${room.game}.name`)} — {room.roomId} ·{' '}
                  {names[room.hostUserId] ?? room.hostUserId.slice(0, 8)}
                </span>
                <span className="text-xs leading-5 text-marquinhos-text-dim">
                  {t('rooms:playerCount', { count: room.playerCount })}
                  {room.spectatorCount > 0
                    ? ` · ${t('rooms:spectatorCount', { count: room.spectatorCount })}`
                    : ''}
                  {room.queueEnabled
                    ? ` · ${t('rooms:queueDepth', { count: room.queueDepth })}`
                    : ''}
                </span>
              </button>
            ))}
          </div>
        </MenuPanel>

        <MenuPanel
          labelledBy="rooms-create-title"
          className="flex flex-col gap-4 p-5 sm:p-6"
        >
          <div className="flex items-center gap-4">
            <h2
              id="rooms-create-title"
              className="shrink-0 font-pixel text-xs leading-relaxed sm:text-sm"
            >
              {t('rooms:createRoom')}
            </h2>
            <div
              aria-hidden="true"
              className="h-px flex-1 bg-marquinhos-border"
            />
          </div>

          {selectedGame ? (
            <>
              <GameEmblem gameId={selectedGame} compact />
              <span className="min-w-0 font-pixel text-sm leading-relaxed break-words">
                {t(`games:${selectedGame}.name`)}
              </span>
              {selectedGame === 'cards' && (
                <div className="flex gap-2">
                  {CARD_RULESETS.map((rulesetId) => {
                    const active =
                      (selectedRuleset ?? DEFAULT_CARD_RULESET) === rulesetId;
                    return (
                      <button
                        key={rulesetId}
                        type="button"
                        onClick={() => setSelectedRuleset(rulesetId)}
                        className={`notch-4 border px-3 py-1.5 font-pixel text-[10px] ${
                          active
                            ? 'border-marquinhos-accent text-marquinhos-accent'
                            : 'border-marquinhos-border text-marquinhos-text-dim'
                        }`}
                      >
                        {t(CARD_RULESET_LABEL_KEYS[rulesetId])}
                      </button>
                    );
                  })}
                </div>
              )}
              {isQueueEligible(selectedGame) && (
                <label className="flex items-center gap-2 text-sm text-marquinhos-text">
                  <input
                    type="checkbox"
                    checked={queueEnabled}
                    onChange={(event) => setQueueEnabled(event.target.checked)}
                  />
                  {t('rooms:enableQueue')}
                </label>
              )}
              <MenuAction
                variant="primary"
                disabled={busy}
                label={t('rooms:createRoom')}
                onSelect={() => void handleCreate()}
              />
            </>
          ) : pickerOpen ? (
            <div className="flex flex-col gap-2">
              {GAME_REGISTRY.filter(
                (g) => g.status === 'PLAY' && !isPrivateCasino(g.id),
              ).map((g) => (
                <MenuAction
                  key={g.id}
                  label={t(`games:${g.id}.name`)}
                  onSelect={() => {
                    setSelectedGame(g.id);
                    setPickerOpen(false);
                    setSelectedRuleset(
                      g.id === 'cards' ? DEFAULT_CARD_RULESET : undefined,
                    );
                    if (!isQueueEligible(g.id)) setQueueEnabled(false);
                  }}
                />
              ))}
            </div>
          ) : (
            <MenuAction
              variant="primary"
              label={t('rooms:selectGame')}
              description={t('common:roomsHint')}
              onSelect={() => setPickerOpen(true)}
            />
          )}

          {actionRejected && (
            <p className="text-xs leading-5 text-marquinhos-danger">
              {t('rooms:actionRejected')}
            </p>
          )}
        </MenuPanel>
      </div>
    </MenuScreen>
  );
}
