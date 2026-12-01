#!/bin/sh
# Live backend web server. The worker overrides this command in docker-compose.prod.yml.
set -e

echo "Backing up database..."
node prisma/backup.js
echo "Applying schema..."
# Without --accept-data-loss, this stops instead of dropping data.
node_modules/.bin/prisma db push --skip-generate
node prisma/seed.js

exec node /web/apps/backend/server.js
