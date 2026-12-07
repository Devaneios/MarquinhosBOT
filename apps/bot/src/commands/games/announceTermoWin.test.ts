import type { GuessRow } from '@marquinhos/contracts/wordle';
import { expect, it } from 'bun:test';
import { Client, type GuildTextBasedChannel } from 'discord.js';
import { announceTermoWin } from './announceTermoWin';

it('includes the result board in the public win announcement', async () => {
  const client = new Client({ intents: [] });
  const messages: unknown[] = [];
  const channel = {
    async send(message: unknown) {
      messages.push(message);
      return {};
    },
  } as unknown as GuildTextBasedChannel;
  const guesses: GuessRow[] = [{ guess: 'termo', feedback: ['correct'] }];
  const result = { attempts: 3, guesses };

  await announceTermoWin(client, channel, 'Jogador', result);
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({
    embeds: [
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Jogador acertou em 3 tentativas!',
        }),
      }),
    ],
  });
  expect(messages[0]).toHaveProperty('files');
});

it('includes a separate illustrated achievement embed in the win message', async () => {
  const client = new Client({ intents: [] });
  const messages: unknown[] = [];
  const channel = {
    async send(message: unknown) {
      messages.push(message);
      return { id: 'message' };
    },
  } as unknown as GuildTextBasedChannel;
  await announceTermoWin(
    client,
    channel,
    'Jogador',
    {
      attempts: 3,
      guesses: [{ guess: 'termo', feedback: ['correct'] }],
    },
    {
      nonce: 'win-test',
      achievements: [
        {
          id: 'letter_a',
          name: 'Letra A',
          icon: '/achievements/pattern_letter_a.png',
          rarity: 'rare',
          rewardXp: 75,
        },
      ],
    },
  );
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({
    nonce: 'win-test',
    enforceNonce: true,
    embeds: [
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Novas conquistas de Jogador',
          description: 'Letra A',
        }),
      }),
    ],
    files: [expect.anything(), expect.anything()],
  });
});
