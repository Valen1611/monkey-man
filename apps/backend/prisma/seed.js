/**
 * Base seed — runs on every container start (see docker-compose / docker-entrypoint.sh).
 *
 * Only fills EMPTY tables, so it never re-creates wallets or categories you deleted or renamed.
 * For a full demo dataset (wipes data first) use: pnpm --filter backend db:demo -- --yes
 */
const { PrismaClient } = require('@prisma/client');
const { DEFAULT_WALLETS, DEFAULT_CATEGORIES } = require('./seed-data');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Base seed: checking wallets and categories...');

  if ((await prisma.wallet.count()) === 0) {
    await prisma.wallet.createMany({ data: DEFAULT_WALLETS });
    console.log(`  ✓ Created ${DEFAULT_WALLETS.length} default wallets`);
  } else {
    console.log('  • Wallets already exist, skipping');
  }

  if ((await prisma.category.count()) === 0) {
    await prisma.category.createMany({ data: DEFAULT_CATEGORIES });
    console.log(`  ✓ Created ${DEFAULT_CATEGORIES.length} default categories`);
  } else {
    console.log('  • Categories already exist, skipping');
  }

  console.log('✅ Base seed done.');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
