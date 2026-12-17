import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import { useNavigateHome } from '@/shared/motion/transitions';
import { DEFAULT_CARD_RULESET } from '@marquinhos/contracts/activity/games/cards';
import { CardTableView } from './CardTable';

// Renders the Cards table inside a multiplayer Room view — driven by
// RoomConnectionContext instead of CardTable's own useColyseusRoom call.
export function CardTableRoomBoard() {
  const ctx = useRoomConnectionContext();
  const navigateHome = useNavigateHome();
  if (!ctx) return null;

  return (
    <CardTableView
      ruleset={DEFAULT_CARD_RULESET}
      connectionState={ctx.connectionState}
      send={ctx.send}
      subscribe={ctx.subscribe}
      resetKey={ctx.subscribe}
      onBack={() => navigateHome()}
    />
  );
}
