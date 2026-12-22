import {
  DiscordSDK,
  DiscordSDKMock,
  Platform,
} from '@discord/embedded-app-sdk';

export const isMock =
  import.meta.env.MODE === 'pr-preview' ||
  (window.self === window.top && import.meta.env.DEV);
const MOCK_GUILD_ID = '123456789012345678';
const MOCK_CHANNEL_ID = '987654321098765432';
let instance: DiscordSDK | DiscordSDKMock | null = null;

// Constructed lazily (instead of at module load) so failures — missing env
// var, missing frame_id because we're not actually embedded in Discord —
// surface through useDiscordIdentity's try/catch as a visible error instead of
// crashing script evaluation before React ever renders anything.
export function getDiscordSdk(): DiscordSDK | DiscordSDKMock {
  if (instance) return instance;

  const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
  if (!clientId) {
    throw new Error('VITE_DISCORD_CLIENT_ID is not set');
  }

  instance = isMock
    ? new DiscordSDKMock(clientId, MOCK_GUILD_ID, MOCK_CHANNEL_ID, null)
    : new DiscordSDK(clientId);
  return instance;
}

// The SDK only sends its handshake once, in its constructor — if that one
// round-trip is ever lost, the singleton is wedged forever (ready() awaits an
// eventBus.once(READY, ...) that will never fire again). Callers that hit a
// handshake failure must drop the instance here so the next getDiscordSdk()
// builds a fresh one and re-sends the handshake.
//
// Deliberately does NOT call instance.close(): that posts an RPC CLOSE
// message to Discord's client, which treats it as "this activity is done" —
// and per a Discord SDK maintainer, the SDK "is designed to support only one
// 'ready handshake' per iframe mounted" (discord/embedded-app-sdk#41). Once
// that one handshake is spent, Discord stops listening to this iframe
// entirely, so close() (like everything else sent from here) goes nowhere —
// confirmed in practice: neither a reload, a fresh handshake, nor an
// explicit close() recovers a dead connection. The only fix is the user
// closing and relaunching the Activity from Discord itself, which nothing on
// this page can trigger.
export function resetDiscordSdk(): void {
  instance = null;
}

export const discordSdk: DiscordSDK | DiscordSDKMock = new Proxy(
  {} as DiscordSDK,
  {
    get(_target, prop, receiver) {
      return Reflect.get(getDiscordSdk(), prop, receiver);
    },
  },
);

// `platform` is read straight off the URL in the SDK constructor, so this is
// stable from the first render — but getDiscordSdk() throws when the client id
// or Discord's own query params (frame_id, instance_id, platform) are missing,
// and callers here run outside useDiscordIdentity's error handling, so a
// failure has to degrade instead of blanking the app.
export function isMobilePlatform(): boolean {
  try {
    return getDiscordSdk().platform === Platform.MOBILE;
  } catch {
    return false;
  }
}
