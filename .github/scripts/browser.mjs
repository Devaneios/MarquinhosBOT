import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const origin = 'http://127.0.0.1:18439';
const tabs = await fetch(
  'http://127.0.0.1:' + process.argv[2] + '/json/list',
).then((r) => r.json());
const socket = new WebSocket(
  tabs.find((t) => t.type === 'page').webSocketDebuggerUrl,
);
const pending = new Map();
const errors = [];
let id = 0;
setTimeout(() => process.exit(1), 30000).unref();
socket.onmessage = ({ data }) => {
  const { id, method, params, result, error } = JSON.parse(data);
  if (method === 'Runtime.exceptionThrown')
    errors.push(params.exceptionDetails.exception?.description);
  if (method === 'Network.webSocketCreated')
    errors.push('Unexpected WebSocket');
  if (
    method === 'Network.requestWillBeSent' &&
    /^https?:/.test(params.request.url) &&
    new URL(params.request.url).origin !== origin
  )
    errors.push(params.request.url);
  if (error) throw Error(error.message);
  pending.get(id)?.(result);
  pending.delete(id);
};
await new Promise((resolve) => (socket.onopen = resolve));
function call(method, params = {}) {
  return new Promise((resolve) => {
    pending.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await call('Runtime.evaluate', {
    expression,
    returnByValue: true,
  });
  return response.result.value;
}
async function waitFor(condition) {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(condition)) return;
    await delay(100);
  }
  throw Error(
    JSON.stringify([
      condition,
      await evaluate('document.body.innerText'),
      errors,
    ]),
  );
}
await call('Network.enable');
await call('Runtime.enable');
await call('Page.navigate', { url: origin });
await waitFor(`!!document.querySelector('a[href="/games/wordle"]')`);
await evaluate(`document.querySelector('a[href="/games/wordle"]').click()`);
await waitFor("document.querySelectorAll('.hg-button').length > 20");
assert.deepEqual(errors, []);
await call('Browser.close');
socket.close();
