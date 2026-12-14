---
title: Thread notifications
---

Run `/topicos` in a server to open a private panel. **Acompanhar este canal**
preselects the current channel. **Adicionar ou editar** applies one mode to
up to 25 text, announcement, forum or media channels at once. Repeat for
different modes. **Remover** lets you select subscriptions on the current
page for immediate removal, including deleted channels.

- **DM com menção se a DM estiver fechada** sends a direct link privately.
  Only Discord error 50007 triggers a public mention in the thread.
- **Somente DM** keeps failures private.
- **Menção no tópico** skips the DM.

Each DM links to the thread and includes a button to unsubscribe from its parent channel.

The bot needs channel visibility and permission to send messages in threads
for mentions. New public threads and forum posts count, including your own.
Joining existing threads, replies and private threads do not trigger alerts.
The bot fetches each member again and checks visibility before delivery.
Delivery is best effort. Missed events and failed sends are not replayed.

Apply migration `0040_thread_subscriptions` before deploying the API and
register the slash command when deploying the bot. In development use
`/dev-topicos` in the configured test channel.

Both API routes require the bot bearer token. The bot supplies the invoking
Discord identity. POST `/api/thread-subscriptions` lists preferences and
optionally updates only the selected channels. A null mode removes them.
GET `/api/thread-subscriptions/:guildId/:channelId` returns candidates for
a parent channel. A saved subscription never grants Discord access.
