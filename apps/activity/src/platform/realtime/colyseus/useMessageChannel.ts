import type { ActivityMessage } from '@/platform/realtime/colyseus/connection';
import { useCallback, useRef } from 'react';

type MessageListener = (message: ActivityMessage) => void;

/**
 * Create a stable subscribe/dispatch pair for forwarding messages from a single
 * room connection to one mounted view without tearing down the connection.
 */
export function useMessageChannel(): {
  subscribe: (listener: MessageListener) => () => void;
  dispatch: MessageListener;
} {
  const listenersRef = useRef(new Set<MessageListener>());

  const subscribe = useCallback((listener: MessageListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const dispatch = useCallback((message: ActivityMessage) => {
    listenersRef.current.forEach((listener) => listener(message));
  }, []);

  return { subscribe, dispatch };
}
