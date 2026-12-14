import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

// The development image has Bun and the installed workspace, without pnpm.
// Keep each app in its own process so database preloads never share teardown.
const results = await Promise.all(
  [
    [root, 'test:dev'],
    [resolve(root, 'apps/api'), 'test'],
    [resolve(root, 'apps/bot'), 'test'],
    [resolve(root, 'apps/activity'), 'test'],
  ].map(
    ([cwd, script]) =>
      Bun.spawn(['bun', 'run', script], {
        cwd,
        env: { ...process.env, NODE_ENV: 'test' },
        stdout: 'inherit',
        stderr: 'inherit',
      }).exited,
  ),
);
process.exitCode = results.some((code) => code !== 0) ? 1 : 0;
