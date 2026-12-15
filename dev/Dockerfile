FROM node:24-bookworm AS deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ pkg-config \
    libpixman-1-dev libcairo2-dev libpango1.0-dev libgif-dev libjpeg-dev \
    && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.10.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
COPY --parents apps/*/package.json packages/*/package.json ./
RUN --mount=type=cache,id=marquinhos-dev-pnpm,target=/pnpm/store \
    HUSKY=0 pnpm install --frozen-lockfile --store-dir=/pnpm/store

FROM oven/bun:1.4.2-debian
COPY --from=deps /usr/local/bin/node /usr/local/bin/node
COPY --from=deps /usr/local/lib/node_modules/pnpm /usr/local/lib/node_modules/pnpm
RUN ln -s ../lib/node_modules/pnpm/bin/pnpm.mjs /usr/local/bin/pnpm
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ pkg-config curl ffmpeg docker-cli \
    libpixman-1-dev libcairo2-dev libpango1.0-dev libgif-dev libjpeg-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=deps /app /app
COPY apps ./apps
COPY packages ./packages
COPY dev ./dev
COPY turbo.json ./
RUN cd apps/api && bun scripts/build-valid-guesses.ts
RUN mkdir -p /app/data
CMD ["bun", "run", "dev"]
