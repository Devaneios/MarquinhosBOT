import type { symbols } from '@marquinhos/contracts/activity/games/slots';
type Icon = (typeof symbols)[number];
export const names: Record<Icon, string> = {
  '🍒': 'Cerejas',
  '🍋': 'Limão',
  '🍊': 'Laranja',
  '🍇': 'Uvas',
  '🔔': 'Sino',
  '⭐': 'Estrela',
  '7️⃣': 'Sete',
  '💎': 'Diamante',
};
const ids: Record<Icon, string> = {
  '🍒': 'cherries',
  '🍋': 'lemon',
  '🍊': 'orange',
  '🍇': 'grapes',
  '🔔': 'bell',
  '⭐': 'star',
  '7️⃣': 'seven',
  '💎': 'diamond',
};
export const hrefFor = (icon: Icon) => '/slots.svg#' + ids[icon];
