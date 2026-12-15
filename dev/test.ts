import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

// Keep the workspace and gateway suites in separate processes. The workspace
// suite runs app and shared-package tests; the gateway suite owns its Vite app.
const results = await Promise.all(
  [
    [root, 'test'],
    [root, 'test:dev'],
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
