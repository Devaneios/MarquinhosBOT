# syntax=docker/dockerfile:1.20
FROM node:24-alpine AS deps
RUN apk add --no-cache python3 make g++
RUN npm install -g pnpm@11.10.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY --parents apps/*/package.json packages/*/package.json ./
# Skip the root Husky hook while retaining native dependency install scripts.
RUN --mount=type=cache,id=pnpm-api,target=/pnpm/store npm pkg delete scripts.prepare \
    && pnpm install --prod --filter-prod 'marquinhos-web-api...' --store-dir=/pnpm/store --frozen-lockfile

FROM oven/bun:1.4.2-alpine AS builder
WORKDIR /app/apps/api
COPY apps/api/scripts/build-valid-guesses.ts ./scripts/
COPY apps/api/wordlist.txt apps/api/devaneios-wordlist.txt ./
RUN bun run scripts/build-valid-guesses.ts

FROM oven/bun:1.4.2-alpine AS runtime
ARG DOCKER_GID=999
WORKDIR /app
RUN apk upgrade --no-cache && apk add --no-cache docker-cli
RUN addgroup -S marquinhos && adduser -S marquinhos -G marquinhos \
    && ( getent group ${DOCKER_GID} > /dev/null || addgroup -g ${DOCKER_GID} dockerhost ) \
    && addgroup marquinhos "$(getent group ${DOCKER_GID} | cut -d: -f1)"
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages ./packages
COPY packages ./packages
COPY package.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/api/tsconfig.json ./apps/api/tsconfig.json
COPY apps/api/scripts/prepareDevelopmentWordle.ts ./apps/api/scripts/
COPY apps/api/src/ ./apps/api/src/
COPY apps/api/wordlist.txt apps/api/devaneios-wordlist.txt ./apps/api/
COPY --from=builder /app/apps/api/valid-guesses.txt ./apps/api/
WORKDIR /app/apps/api
RUN mkdir -p /app/data && chown marquinhos:marquinhos /app/data
RUN bun -e "const pkg = await Bun.file('/app/apps/api/package.json').json(); for (const name of Object.keys(pkg.dependencies)) { if (name.startsWith('@marquinhos/')) continue; try { await import(name) } catch (error) { throw new Error(name + ': ' + error.message) } } await import('@marquinhos/database/migrate'); if (!(await Bun.file('/app/packages/database/drizzle/meta/_journal.json').exists())) throw new Error('database migrations missing from image'); process.exit(0)"
USER marquinhos
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:${HTTP_PORT:-3000}/api/health || exit 1
CMD ["bun", "src/main.ts"]
