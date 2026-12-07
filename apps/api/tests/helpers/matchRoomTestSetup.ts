import { afterAll, afterEach, beforeAll } from 'bun:test';
import { testRoomDependencies } from './realtimeTestDependencies';

type ColyseusTestServer = import('@colyseus/testing').ColyseusTestServer;

/** Registers one isolated MatchRoom server and its cleanup for a test file. */
export function registerMatchRoomTestServer(
  onReady: (server: ColyseusTestServer) => void,
): void {
  let server: ColyseusTestServer | undefined;

  beforeAll(async () => {
    const { createMatchRoom } = await import('../../src/realtime/MatchRoom');
    const { bootColyseusTestServer } = await import('./colyseusTestServer');
    server = await bootColyseusTestServer((testServer) => {
      testServer
        .define('match', createMatchRoom(testRoomDependencies))
        .filterBy(['roomKey']);
    });
    onReady(server);
  });

  afterEach(async () => {
    if (server) await server.cleanup();
  });

  afterAll(async () => {
    if (server) await server.shutdown();
  });
}
