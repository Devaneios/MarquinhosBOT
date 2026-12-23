# syntax=docker/dockerfile:1.20
FROM node:24-alpine AS deps
RUN npm install -g pnpm@11.10.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY --parents apps/*/package.json packages/*/package.json ./
RUN --mount=type=cache,id=pnpm-activity,target=/pnpm/store HUSKY=0 pnpm install --filter 'marquinhos-activity-client...' --store-dir=/pnpm/store --frozen-lockfile

FROM oven/bun:1.4.2-alpine AS builder
WORKDIR /app
COPY --from=deps /app /app
COPY packages ./packages
COPY apps/activity ./apps/activity
COPY apps/api/wordlist.txt apps/api/devaneios-wordlist.txt ./apps/api/
ARG VITE_API_ORIGIN
ARG VITE_DISCORD_CLIENT_ID
ENV VITE_API_ORIGIN=$VITE_API_ORIGIN
ENV VITE_DISCORD_CLIENT_ID=$VITE_DISCORD_CLIENT_ID
WORKDIR /app/apps/activity
RUN bun run build

FROM nginx:1.29-alpine3.22
RUN apk upgrade --no-cache
COPY deploy/nginx/activity.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/activity/dist /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
