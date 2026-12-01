# Images for the live instance (docker-compose.prod.yml). Only the last two stages ship:
# everything needed just to install or compile stays behind in the earlier ones.
FROM node:22-bookworm-slim AS base
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS manifests
ENV CI=true
RUN corepack enable
# Manifests first: dependencies are only reinstalled when these change, not on every edit
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/

FROM manifests AS deps
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build-frontend
COPY apps/frontend apps/frontend
# Inlined into the browser bundle at build time, so they must be build args
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_API_SECRET
RUN pnpm --filter frontend build

FROM deps AS build-backend
COPY apps/backend apps/backend
# Throwaway DB path: nothing at build time may reach real data
RUN pnpm --filter backend exec prisma generate && DATABASE_URL=file:/tmp/build.db pnpm --filter backend build

# Dependencies of the Gmail worker, seeds and Prisma CLI. Next is left out: the web server brings its own
FROM manifests AS backend-runtime
RUN pnpm install --prod --frozen-lockfile --ignore-scripts --filter @monkey-man/backend
COPY apps/backend/prisma apps/backend/prisma
# db push here also downloads the schema engine, so starting up never needs the network
RUN cd apps/backend && node_modules/.bin/prisma generate && DATABASE_URL=file:/tmp/build.db node_modules/.bin/prisma db push --skip-generate \
  && cd /app/node_modules/.pnpm && rm -rf next@* @next+* @img+* sharp@* typescript@* \
  && find . -type f \( -name '*.d.ts' -o -name '*.d.mts' -o -name '*.map' \) -delete

FROM base AS frontend
ENV NODE_ENV=production HOSTNAME=0.0.0.0
COPY --from=build-frontend /app/apps/frontend/.next/standalone ./
COPY --from=build-frontend /app/apps/frontend/.next/static apps/frontend/.next/static
COPY --from=build-frontend /app/apps/frontend/public apps/frontend/public
CMD ["node", "apps/frontend/server.js"]

FROM base AS backend
ENV NODE_ENV=production HOSTNAME=0.0.0.0
COPY --from=build-backend /app/apps/backend/.next/standalone /web
COPY --from=backend-runtime /app/node_modules node_modules
COPY --from=backend-runtime /app/apps/backend/node_modules apps/backend/node_modules
COPY apps/backend/package.json apps/backend/
COPY apps/backend/prisma apps/backend/prisma
COPY apps/backend/src apps/backend/src
COPY apps/backend/worker apps/backend/worker
COPY docker-entrypoint.sh ./
WORKDIR /app/apps/backend
CMD ["sh", "/app/docker-entrypoint.sh"]
