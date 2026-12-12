import type { SlotsRecords } from '@marquinhos/contracts/activity/games/slots';
import { useTranslation } from 'react-i18next';

export function Records({ records }: { records: SlotsRecords }) {
  const { t } = useTranslation('games', { keyPrefix: 'slots' });
  const { wins, spins, best, prizes, wagered, multiplier, top } = records;
  return (
    <section className="slots-records">
      <p>
        {t('lifetime', { wins, spins })}
        <small>
          {t('summary', { amount: wagered, net: prizes - wagered })}
        </small>
        <small>{t('record', { best, multiplier })}</small>
      </p>
      <h3>{t('badges')}</h3>
      <ul>
        {(
          [
            ['first', wins > 0],
            ['trio', multiplier > 2],
            ['diamond', multiplier === 60],
          ] as const
        ).map(([key, earned]) => (
          <li key={key} data-earned={earned}>
            <span aria-label={earned ? t('earned') : t('locked')}>
              {earned ? '★' : '☆'}
            </span>{' '}
            {t(key)}
          </li>
        ))}
      </ul>
      <h3>{t('top')}</h3>
      {top.length ? (
        <ol>
          {top.map(({ prize, mine }, index) => (
            <li key={index}>
              {mine ? t('me') : t('player')} <b>{prize}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p>{t('empty')}</p>
      )}
    </section>
  );
}
