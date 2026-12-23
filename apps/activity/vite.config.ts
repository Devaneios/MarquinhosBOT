import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

// Only ship the requested length, keeping API source and draw state out of the client.
function wordleReviewLists(): Plugin {
  return {
    name: 'wordle-review-lists',
    resolveId(id) {
      if (/^virtual:wordle-review-[56]$/.test(id)) return '\0' + id;
    },
    load(id) {
      if (!id.startsWith('\0virtual:wordle-review-')) return;
      const length = Number(id.slice(-1));
      const read = (name: string) => {
        const path = fileURLToPath(new URL('../api/' + name, import.meta.url));
        this.addWatchFile(path);
        return readFileSync(path, 'utf8')
          .split('\n')
          .map((word) => word.trim())
          .filter((word) => word.length === length);
      };
      const answers = new Set([
        ...read('wordlist.txt'),
        ...read('devaneios-wordlist.txt'),
      ]);
      const extra = read('valid-guesses.txt').filter(
        (word) => !answers.has(word),
      );
      return (
        'export default ' + JSON.stringify({ answers: [...answers], extra })
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, import.meta.dirname, ''), ...process.env };
  const target = env.DEV_API_TARGET || 'http://127.0.0.1:3000';
  const publicHost = env.DEV_PUBLIC_ORIGIN
    ? new URL(env.DEV_PUBLIC_ORIGIN).hostname
    : undefined;

  return {
    plugins: [react(), tailwindcss(), wordleReviewLists()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      allowedHosts: publicHost ? [publicHost] : [],
      proxy: {
        '/api/': { target, changeOrigin: true },
        '/colyseus/': {
          target,
          changeOrigin: true,
          ws: true,
          rewrite: (path: string) => path.replace(/^\/colyseus/, ''),
        },
      },
    },
  };
});
