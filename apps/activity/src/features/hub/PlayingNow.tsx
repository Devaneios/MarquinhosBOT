import { PlayingNowContext } from '@/platform/discord/presenceContext';
import { useContext, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function PlayingNow() {
  const live = useContext(PlayingNowContext);
  const { t } = useTranslation(['common', 'games']);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!live) return null;
  return (
    <>
      <button
        type="button"
        className="-my-2 flex min-h-9 items-center gap-2 rounded-sm border border-marquinhos-border bg-marquinhos-panel px-2.5 text-xs font-semibold hover:border-marquinhos-accent focus-visible:outline-2 focus-visible:outline-marquinhos-accent sm:text-sm"
        aria-haspopup="dialog"
        aria-controls="playing-now-dialog"
        aria-label={t('hub.live')}
        onClick={() => dialog.current?.showModal()}
      >
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${live.members.length ? 'bg-emerald-400' : 'bg-marquinhos-text-dim'}`}
        />
        <span className="max-[355px]:sr-only">{t('hub.live')}</span>
        <svg
          className="hidden max-[355px]:block"
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <circle cx="7" cy="6" r="3" />
          <circle cx="15" cy="7" r="2.5" />
          <path d="M1 17v-2a6 5 0 0 1 12 0v2zm14 0v-2q0-2-1-4 5 0 5 5v1z" />
        </svg>
        <span className="text-marquinhos-accent">{live.members.length}</span>
      </button>
      <dialog
        id="playing-now-dialog"
        ref={dialog}
        aria-labelledby="playing-now"
        className="m-auto max-h-[90dvh] w-[min(35rem,92vw)] overflow-y-auto rounded-lg border border-marquinhos-border bg-marquinhos-panel p-0 text-marquinhos-text shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <h2 id="playing-now" className="font-pixel text-xs sm:text-sm">
              {t('hub.live')}{' '}
              <span className="text-marquinhos-accent">
                {live.members.length}
              </span>
            </h2>
            <button
              type="button"
              className="grid size-10 place-items-center rounded-sm border border-marquinhos-border hover:border-marquinhos-accent"
              aria-label={t('hub.close')}
              onClick={() => dialog.current?.close()}
            >
              <svg
                aria-hidden="true"
                width="18"
                height="18"
                viewBox="0 0 18 18"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 3l12 12M3 15L15 3" />
              </svg>
            </button>
          </div>
          {live.members.length ? (
            <ul className="mt-2 max-h-64 divide-y divide-marquinhos-border overflow-auto">
              {live.members.map(({ game, userId, role }) => (
                <li key={userId} className="flex items-center gap-3 py-3">
                  <img
                    src={`/presence/${game}.png`}
                    alt=""
                    width="44"
                    height="44"
                    className="rounded-md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      {live.names[userId] ?? t('hub.participant')}
                    </p>
                    <p className="text-sm text-marquinhos-text-dim">
                      {t(`hub.${role}`, { game: t(`games:${game}.name`) })}
                    </p>
                  </div>
                  <Link
                    className="shrink-0 rounded-sm border border-marquinhos-border px-3 py-2.5 text-sm font-semibold text-marquinhos-accent hover:border-marquinhos-accent"
                    to={role === 'solo' ? '/games/' + game : '/rooms'}
                  >
                    {t(role === 'solo' ? 'hub.play' : 'hub.rooms')}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="my-2 text-sm">{t(`hub.${live.status}`)}</p>
          )}
          <div className="mt-4 border-t border-marquinhos-border pt-2">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={live.sharing}
                onChange={(e) => live.setSharing(e.target.checked)}
                aria-describedby="sharing-help"
                className="size-4 accent-amber-400"
              />
              {t('hub.share')}
            </label>
            <p
              id="sharing-help"
              className="mt-2 text-xs leading-relaxed text-marquinhos-text-dim"
            >
              {t('hub.sharingHelp')}
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
