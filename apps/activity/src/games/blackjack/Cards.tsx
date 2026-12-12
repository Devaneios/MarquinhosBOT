import { ranks, suits } from '@marquinhos/contracts/activity/games/blackjack';
import { handValue } from '@marquinhos/domain/games/casino/blackjack';
import { useTranslation } from 'react-i18next';

const shapes = [
  'M5 0h2v2h2v2h2v2h1v3h-1v1H8V9H7v2h2v1H3v-1h2V9H4v1H1V9H0V6h1V4h2V2h2z',
  'M1 1h4v1h2V1h4v1h1v4h-1v1h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1V6H0V2h1z',
  'M5 0h2v2h2v2h2v1h1v2h-1v1H9v2H7v2H5v-2H3V8H1V7H0V5h1V4h2V2h2z',
  'M4 0h4v1h1v3H8v1h3v1h1v3h-1v1H8V9H7v2h2v1H3v-1h2V9H4v1H1V9H0V6h1V5h3V4H3V1h1z',
];
function Card({ id }: { id: number }) {
  const suit = Math.floor(id / 13);
  const rank = ranks[id % 13];
  return (
    <div
      className="bj-card"
      data-red={suit === 1 || suit === 2}
      aria-label={rank! + suits[suit]}
      role="img"
    >
      <b>{rank}</b>
      <span>{suits[suit]}</span>
      <svg
        viewBox="0 0 12 12"
        fill="currentColor"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <path d={shapes[suit]} />
      </svg>
      <b>{rank}</b>
    </div>
  );
}
export function Cards({
  cards,
  hidden = false,
  label,
}: {
  cards: number[];
  hidden?: boolean;
  label: string;
}) {
  const { t } = useTranslation('games', { keyPrefix: 'blackjack' });
  const { soft, total } = handValue(cards);
  return (
    <div className="bj-hand">
      <div className="bj-label">
        {label}{' '}
        {cards.length > 0 && (
          <strong>
            {soft && total < 21 && cards.length > 1 ? total - 10 + ' / ' : ''}
            {total}
          </strong>
        )}
      </div>
      <div className="bj-cards" data-many={cards.length >= 5}>
        {cards.map((id) => (
          <Card key={id} id={id} />
        ))}
        {hidden && (
          <div
            role="img"
            aria-label={t('hidden')}
            className="bj-card bj-back"
          />
        )}
        {!cards.length && (
          <>
            <i />
            <i />
          </>
        )}
      </div>
    </div>
  );
}
