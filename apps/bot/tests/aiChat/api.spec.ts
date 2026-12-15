import { HttpClient } from '@marquinhos/api-client/bot';
import { describe, expect, it, spyOn } from 'bun:test';
import { respondToTag } from '../../src/services/aiChat/api';

describe('aiChat api.respondToTag', () => {
  it('uses a 120 second timeout, since an agent_task reply can involve a multi-iteration tool-calling loop that outlasts the default timeout', async () => {
    const postSpy = spyOn(HttpClient.prototype, 'request').mockResolvedValue({
      data: { status: 'ok' },
    });

    await respondToTag({
      userId: 'u1',
      guildId: 'g1',
      channelId: 'c1',
      content: 'lista os arquivos em /repo',
      recentMessages: [],
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/api/ai-chat/respond',
      expect.objectContaining({ method: 'POST', timeout: 120000 }),
    );

    postSpy.mockRestore();
  });

  it.each(['trick_riddle', 'praise_thanks', 'follow_up_on_bot'])(
    'accepts the %s category the API classifies into',
    async (category) => {
      const postSpy = spyOn(HttpClient.prototype, 'request').mockResolvedValue({
        data: { status: 'ok', category, reply: 'oi' },
      });

      const response = await respondToTag({
        userId: 'u1',
        guildId: 'g1',
        channelId: 'c1',
        content: 'valeu marquinhos',
        recentMessages: [],
      });

      expect(response.data.category).toBe(category);

      postSpy.mockRestore();
    },
  );
});
