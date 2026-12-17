import { useRoomConnectionContext } from '@/platform/realtime/colyseus/RoomConnectionContext';
import { useNavigateHome } from '@/shared/motion/transitions';
import { PongArenaView } from './PongBoard';

// Renders Pong inside a multiplayer Room view — driven by
// RoomConnectionContext instead of PongBoard's own useColyseusRoom call.
export function PongRoomBoard() {
  const ctx = useRoomConnectionContext();
  const navigateHome = useNavigateHome();
  if (!ctx) return null;

  return (
    <PongArenaView
      resetKey={ctx.subscribe}
      mode="multi"
      sound
      connectionState={ctx.connectionState}
      send={ctx.send}
      subscribe={ctx.subscribe}
      onMainMenu={() => navigateHome()}
    />
  );
}
