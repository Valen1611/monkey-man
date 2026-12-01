# Image for the live instance (docker-compose.prod.yml). Keeps full node_modules because the
# Gmail worker and the Prisma CLI need them at runtime.
FROM node:22-bookworm-slim
RUN apt-get update -y && apt-get install -y openssl curl && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
ENV CI=true
# Manifests first: dependencies (1.5 GB) are only reinstalled when these change, not on every edit
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY . .

ARG APP_NAME
# Inlined into the browser bundle at build time, so they must be build args.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_API_SECRET
ENV APP_NAME=${APP_NAME} NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} NEXT_PUBLIC_API_SECRET=${NEXT_PUBLIC_API_SECRET}
RUN if [ "$APP_NAME" = backend ]; then pnpm --filter backend exec prisma generate; fi
# Throwaway DB path: nothing at build time may reach real data.
RUN DATABASE_URL=file:/tmp/build.db pnpm --filter ${APP_NAME} build && rm -rf apps/${APP_NAME}/.next/cache

ENV NODE_ENV=production HOSTNAME=0.0.0.0
WORKDIR /app/apps/${APP_NAME}
CMD ["sh", "/app/docker-entrypoint.sh"]
