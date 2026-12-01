#!/bin/sh
# Live web servers. The worker overrides this command in docker-compose.prod.yml.
set -e

if [ "$APP_NAME" = backend ]; then
  echo "Backing up database..."
  node prisma/backup.js
  echo "Applying schema..."
  # Without --accept-data-loss, this stops instead of dropping data.
  node_modules/.bin/prisma db push --skip-generate
  node prisma/seed.js
fi

exec node_modules/.bin/next start
