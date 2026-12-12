FROM node:22-slim AS base
WORKDIR /app
RUN corepack enable && apt-get update && apt-get install -y python3 make g++ sqlite3 && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile || pnpm install

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @sprintdm/shared build && pnpm --filter @sprintdm/api build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "apps/api/dist/entries/server.js"]
