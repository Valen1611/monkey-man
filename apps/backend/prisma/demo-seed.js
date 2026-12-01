/**
 * Demo dataset: WIPES all financial data and generates ~18 months of realistic history.
 *
 *   pnpm --filter backend db:demo -- --yes
 *
 * Wiped:     transactions, wallets, categories, budgets, savings (accounts, movements, trades, quotes), worker logs.
 * Preserved: SyncState (Gmail cursor — wiping it would re-import real emails),
 *            ParserRule (re-linked to the new categories/wallets by name; unmatched links are cleared),
 *            wallet logos (imageUrl) for wallets whose name matches a demo wallet.
 *
 * Deterministic (seeded PRNG) and relative to today, so re-running gives the same shape of data.
 * Wallet balances are produced through the real ledger code (createTransactionWithBalance).
 */
const { PrismaClient } = require('@prisma/client');
if (process.env.MONKEY_ENV === 'live') {
  console.error('Refusing to run: this script writes fake data and MONKEY_ENV=live.');
  process.exit(1);
}
const { DEMO_CATEGORIES } = require('./seed-data');
const { createTransactionWithBalance } = require('../src/lib/transactionOperations');

// DATABASE_URL lets you target another SQLite file (e.g. a copy) instead of the schema's default
const prisma = new PrismaClient(process.env.DATABASE_URL ? { datasources: { db: { url: process.env.DATABASE_URL } } } : undefined);
const MONTHS = 18;
const MONTHLY_INFLATION = 0.022; // prices in the past are lower

// ─── Deterministic randomness ────────────────────────────────────────────────
let seed = 20261107;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + rand() * (b - a);
const int = (a, b) => Math.floor(between(a, b + 1));
const chance = (p) => rand() < p;
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const round = (v, to = 100) => Math.round(v / to) * to;

// ─── Calendar helpers ─────────────────────────────────────────────────────────
const TODAY = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

function monthInfo(back) {
  const start = new Date(TODAY.getFullYear(), TODAY.getMonth() - back, 1);
  const daysInMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const lastDay = back === 0 ? TODAY.getDate() : daysInMonth;
  return { start, daysInMonth, lastDay, key: ym(start), monthIndex: start.getMonth() /* 0=Jan */ };
}

/** ISO timestamp for a day in the month, or null if that day is in the future. */
function at(month, day, hour = int(8, 21)) {
  if (day > month.lastDay) return null;
  const d = new Date(month.start.getFullYear(), month.start.getMonth(), day, hour, int(0, 59));
  return d.toISOString();
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  if (!process.argv.includes('--yes')) {
    console.error('This WIPES all transactions, wallets, categories, budgets and savings.\nRe-run with --yes to confirm.');
    process.exit(1);
  }

  // 1. Remember what we keep
  const oldWallets = await prisma.wallet.findMany();
  const logoByName = new Map(oldWallets.filter((w) => w.imageUrl).map((w) => [w.name, w.imageUrl]));
  const oldRules = await prisma.parserRule.findMany({ include: { category: true, wallet: true } });

  // 2. Wipe (FK order)
  console.log('🧨 Wiping data...');
  await prisma.$transaction([
    prisma.investmentTrade.deleteMany(),
    prisma.savingsMovement.deleteMany(),
    prisma.assetQuote.deleteMany(),
    prisma.transaction.deleteMany(),
    prisma.budget.deleteMany(),
    prisma.parserRule.deleteMany(),
    prisma.savingsAccount.deleteMany(),
    prisma.wallet.deleteMany(),
    prisma.category.deleteMany(),
    prisma.workerLog.deleteMany(),
  ]);

  // 3. Base entities
  const startF = Math.pow(1 + MONTHLY_INFLATION, -(MONTHS - 1));
  const walletDefs = [
    { name: 'Santander', color: '#dc2626', balance: round(900000 * startF, 1000) },
    { name: 'MercadoPago', color: '#2563eb', balance: round(250000 * startF, 1000) },
    { name: 'Cash', color: '#16a34a', balance: round(60000 * startF, 1000) },
  ];
  const W = {};
  for (const w of walletDefs) {
    W[w.name] = await prisma.wallet.create({ data: { ...w, imageUrl: logoByName.get(w.name) ?? null } });
  }
  const C = {};
  for (const c of DEMO_CATEGORIES) C[c.name] = await prisma.category.create({ data: c });

  const S = {};
  const savingsDefs = [
    { key: 'emergency', name: 'Emergency Fund', kind: 'SAVINGS', color: '#0d9488', institution: 'Santander', goalAmount: 3000000, goalDate: '2027-06-30', notes: 'Six months of fixed costs, in a remunerated account.' },
    { key: 'fixed', name: 'Plazo Fijo', kind: 'FIXED_TERM', color: '#7c3aed', institution: 'Galicia', notes: 'Renewed every 30 days.' },
    { key: 'broker', name: 'Broker IOL', kind: 'INVESTMENT', color: '#2563eb', institution: 'InvertirOnline', goalAmount: 8000000, goalDate: '2028-12-31', notes: 'Long-term portfolio: CEDEARs, ETF and bonds.' },
    { key: 'crypto', name: 'Crypto', kind: 'CRYPTO', color: '#ca8a04', institution: 'Binance' },
    { key: 'vacation', name: 'Japan Trip', kind: 'SAVINGS', color: '#db2777', institution: 'MercadoPago', goalAmount: 1800000, goalDate: '2027-04-01' },
  ];
  for (const s of savingsDefs) {
    const { key, ...data } = s;
    S[key] = await prisma.savingsAccount.create({ data });
  }

  // 4. Generate events chronologically
  const txs = []; // wallet transactions, created later through the ledger
  const movements = [];
  const trades = [];
  const budgets = [];
  const cash = { emergency: 0, fixed: 0, broker: 0, crypto: 0, vacation: 0 }; // simulated savings cash

  const add = (date, amount, category, wallet, extra = {}) => {
    if (!date) return;
    txs.push({ date, amount: round(amount), categoryId: category ? C[category].id : null, walletId: W[wallet].id, isAutomatic: wallet !== 'Cash' && chance(0.75), ...extra });
  };
  const save = (date, amount, account, wallet, description) => {
    if (!date) return;
    amount = round(amount, 1000);
    cash[account] += amount;
    add(date, amount, 'Savings Transfer', wallet, { savingsAccountId: S[account].id, description, isAutomatic: false });
  };

  // Asset price paths (ARS), random walks with drift
  const assets = {
    AAPL: { type: 'CEDEAR', name: 'Apple Inc.', price: 9800, drift: 0.03, vol: 0.06 },
    MSFT: { type: 'CEDEAR', name: 'Microsoft Corp.', price: 12500, drift: 0.031, vol: 0.05 },
    KO: { type: 'CEDEAR', name: 'Coca-Cola Co.', price: 8600, drift: 0.024, vol: 0.035 },
    SPY: { type: 'ETF', name: 'SPDR S&P 500 ETF', price: 19500, drift: 0.029, vol: 0.04 },
    AL30: { type: 'BOND', name: 'Bonar 2030', price: 52000, drift: 0.027, vol: 0.05 },
    BTC: { type: 'CRYPTO', name: 'Bitcoin', price: 58000000, drift: 0.04, vol: 0.12 },
    ETH: { type: 'CRYPTO', name: 'Ethereum', price: 2900000, drift: 0.03, vol: 0.15 },
  };
  const held = Object.fromEntries(Object.keys(assets).map((k) => [k, 0]));
  const buy = (date, account, ticker, budget) => {
    const a = assets[ticker];
    const fees = round(budget * 0.006, 10);
    let qty = a.type === 'CRYPTO' ? Math.floor(((budget - fees) / a.price) * 1e6) / 1e6 : Math.floor((budget - fees) / a.price);
    if (qty <= 0 || !date) return;
    const price = round(a.price, a.price > 100000 ? 1000 : 10);
    const cost = qty * price + fees;
    if (cost > cash[account]) return;
    cash[account] -= cost;
    held[ticker] += qty;
    trades.push({ accountId: S[account].id, date: date.slice(0, 10), side: 'BUY', assetType: a.type, ticker, assetName: a.name, quantity: qty, price, fees });
  };
  const sell = (date, account, ticker, share) => {
    const a = assets[ticker];
    let qty = a.type === 'CRYPTO' ? Math.floor(held[ticker] * share * 1e6) / 1e6 : Math.floor(held[ticker] * share);
    if (qty <= 0 || !date) return;
    const price = round(a.price, a.price > 100000 ? 1000 : 10);
    const fees = round(qty * price * 0.006, 10);
    cash[account] += qty * price - fees;
    held[ticker] -= qty;
    trades.push({ accountId: S[account].id, date: date.slice(0, 10), side: 'SELL', assetType: a.type, ticker, assetName: a.name, quantity: qty, price, fees, note: 'Rebalance' });
  };

  for (let back = MONTHS - 1; back >= 0; back--) {
    const m = monthInfo(back);
    const f = Math.pow(1 + MONTHLY_INFLATION, -back);
    const isBonusMonth = m.monthIndex === 5 || m.monthIndex === 11; // aguinaldo: June & December
    const isTravelMonth = m.monthIndex === 0 || m.monthIndex === 6; // summer & winter holidays
    const n = (v) => v * f;

    for (const a of Object.values(assets)) a.price *= 1 + a.drift + a.vol * (rand() * 2 - 1);

    // ── Income
    const salary = n(1450000);
    add(at(m, 1, 9), salary, 'Salary', 'Santander', { description: 'Haberes - Acme SA' });
    if (isBonusMonth) add(at(m, int(18, 22), 10), salary / 2, 'Salary', 'Santander', { description: 'Aguinaldo SAC' });
    for (let i = 0; i < int(0, 2); i++) add(at(m, int(5, 27)), n(between(120000, 380000)), 'Freelance & Side Income', 'MercadoPago', { description: pick(['Proyecto web - cliente', 'Consultoría', 'Diseño landing', 'Mantenimiento mensual']) });
    if (chance(0.25)) add(at(m, int(3, 25)), n(between(8000, 45000)), 'Refunds & Other Income', 'MercadoPago', { description: pick(['Reintegro Mercado Libre', 'Devolución compra', 'Cashback tarjeta']) });

    // ── Wallet top-ups
    add(at(m, 2, 10), n(115000), 'Internal Transfer', 'Santander', { toWalletId: W.MercadoPago.id, description: 'Transferencia a MercadoPago' });
    add(at(m, int(8, 12), 13), n(102000), 'Internal Transfer', 'Santander', { toWalletId: W.Cash.id, description: 'Extracción cajero', isAutomatic: true });

    // ── Fixed
    add(at(m, 5, 11), n(430000), 'Rent & Housing', 'Santander', { description: 'Alquiler depto' });
    add(at(m, int(10, 14)), n(between(18000, 34000)), 'Utilities & Bills', 'Santander', { description: 'Edenor' });
    add(at(m, int(12, 16)), n(between(12000, 26000)), 'Utilities & Bills', 'Santander', { description: 'Metrogas' });
    add(at(m, int(15, 18)), n(9800), 'Utilities & Bills', 'Santander', { description: 'AySA' });
    add(at(m, 8), n(27500), 'Internet & Phone', 'Santander', { description: 'Personal Fibra + móvil' });
    add(at(m, 6), n(9200), 'Subscriptions', 'MercadoPago', { description: 'Netflix' });
    add(at(m, 9), n(4400), 'Subscriptions', 'MercadoPago', { description: 'Spotify' });
    add(at(m, 14), n(21000), 'Subscriptions', 'Santander', { description: 'ChatGPT Plus' });
    add(at(m, 20), n(61000), 'Taxes (Monotributo)', 'Santander', { description: 'Monotributo ARCA' });
    add(at(m, 3), n(34000), 'Gym & Sports', 'MercadoPago', { description: 'SmartFit' });
    add(at(m, 11), n(39000), 'Insurance', 'Santander', { description: 'La Caja - seguro auto' });

    // ── Variable
    for (let i = 0; i < int(4, 6); i++) add(at(m, int(1, m.daysInMonth)), n(between(32000, 78000)), 'Food & Groceries', pick(['Santander', 'Santander', 'MercadoPago', 'Cash']), { description: pick(['Coto', 'Carrefour', 'Día', 'Jumbo', 'Verdulería', 'Chino del barrio']) });
    for (let i = 0; i < int(2, 6); i++) add(at(m, int(1, m.daysInMonth), int(13, 23)), n(between(14000, 42000)), 'Dining Out', pick(['MercadoPago', 'Santander', 'MercadoPago']), { description: pick(['Rappi', 'PedidosYa', 'Café Martínez', 'Parrilla', 'Sushi', 'Birra con amigos']) });
    for (let i = 0; i < int(6, 10); i++) add(at(m, int(1, m.daysInMonth)), n(between(1500, 4500)), 'Transportation', 'MercadoPago', { description: 'Carga SUBE' });
    for (let i = 0; i < int(1, 4); i++) add(at(m, int(1, m.daysInMonth), int(18, 23)), n(between(5000, 14000)), 'Transportation', 'MercadoPago', { description: pick(['Uber', 'Cabify', 'DiDi']) });
    for (let i = 0; i < int(0, 3); i++) add(at(m, int(1, m.daysInMonth)), n(between(25000, 160000)), 'Shopping', pick(['MercadoPago', 'Santander']), { description: pick(['Mercado Libre', 'Zara', 'Nike', 'Fravega', 'Easy']) });
    for (let i = 0; i < int(1, 3); i++) add(at(m, int(1, m.daysInMonth), int(17, 23)), n(between(8000, 30000)), 'Entertainment', pick(['MercadoPago', 'Santander', 'Cash']), { description: pick(['Cine Hoyts', 'Steam', 'Teatro', 'Recital', 'Bowling']) });
    if (chance(0.45)) add(at(m, int(1, m.daysInMonth)), n(between(12000, 70000)), 'Healthcare', pick(['Santander', 'MercadoPago']), { description: pick(['Farmacity', 'Consulta médica', 'Odontólogo']) });
    if (isTravelMonth) {
      add(at(m, int(3, 8)), n(between(380000, 650000)), 'Travel', 'Santander', { description: pick(['Despegar - vuelos', 'Hotel Bariloche', 'Airbnb Mar del Plata']) });
      add(at(m, int(10, 20)), n(between(90000, 180000)), 'Travel', 'MercadoPago', { description: 'Gastos de viaje' });
    }
    if (m.monthIndex === 11) add(at(m, int(18, 24)), n(between(60000, 140000)), 'Gifts', 'MercadoPago', { description: 'Regalos de fin de año' });
    else if (chance(0.15)) add(at(m, int(1, m.daysInMonth)), n(between(15000, 50000)), 'Gifts', 'MercadoPago', { description: 'Regalo cumpleaños' });

    // ── Savings (monthly habit, bigger with aguinaldo)
    const isLastMonth = back === 0;
    save(at(m, 2, 11), n(isBonusMonth ? 260000 : 140000), 'emergency', 'Santander', 'Saved → Emergency Fund');
    save(at(m, 3, 12), n(isBonusMonth ? 350000 : 110000), 'broker', 'Santander', 'Saved → Broker IOL');
    if (back % 3 === 0) save(at(m, 4, 12), n(320000), 'fixed', 'Santander', 'Saved → Plazo Fijo');
    if (back % 2 === 0) save(at(m, int(5, 15), 20), n(55000), 'crypto', 'MercadoPago', 'Saved → Crypto');
    if (back <= 8) save(at(m, 6, 19), n(115000), 'vacation', 'MercadoPago', 'Saved → Japan Trip');

    // Occasional withdrawals: a travel month dips into the emergency fund; one car repair
    if (isTravelMonth && at(m, 9)) {
      const w = round(n(180000), 1000);
      cash.emergency -= w;
      add(at(m, 9, 10), -w, 'Savings Transfer', 'Santander', { savingsAccountId: S.emergency.id, description: 'Withdrawn ← Emergency Fund', isAutomatic: false });
    }
    if (back === 6) {
      const w = round(n(240000), 1000);
      cash.emergency -= w;
      add(at(m, 17, 12), -w, 'Savings Transfer', 'Santander', { savingsAccountId: S.emergency.id, description: 'Arreglo del auto', isAutomatic: false });
    }

    // Yield: remunerated account (~2.2%/mo) and fixed-term (~2.6%/mo), credited at month end
    const yieldDay = back === 0 ? null : m.daysInMonth;
    for (const [acc, rate] of [['emergency', 0.022], ['fixed', 0.026]]) {
      const y = round(cash[acc] * rate, 10);
      if (yieldDay && y > 0) {
        cash[acc] += y;
        movements.push({ accountId: S[acc].id, type: 'YIELD', amount: y, date: ymd(new Date(m.start.getFullYear(), m.start.getMonth(), yieldDay)), note: acc === 'fixed' ? 'Intereses plazo fijo' : 'Rendimiento cuenta remunerada' });
      }
    }

    // Broker: invest most of the cash; rebalance now and then; quarterly dividends
    const brokerDate = at(m, 4, 15);
    if (brokerDate) {
      const tickers = pick([['SPY', 'AAPL'], ['MSFT', 'KO'], ['SPY', 'AL30'], ['AAPL', 'MSFT', 'AL30']]);
      const budget = cash.broker * 0.9;
      for (const t of tickers) buy(brokerDate, 'broker', t, budget / tickers.length);
      if (back === 4) sell(at(m, 21, 15), 'broker', 'KO', 0.5);
      if (back === 10) sell(at(m, 18, 15), 'broker', 'AL30', 0.4);
      if (back % 3 === 1 && held.KO + held.AAPL + held.MSFT > 0) {
        const div = round((held.KO * assets.KO.price + held.MSFT * assets.MSFT.price) * 0.004, 10);
        if (div > 0 && at(m, 25)) {
          cash.broker += div;
          movements.push({ accountId: S.broker.id, type: 'YIELD', amount: div, date: at(m, 25).slice(0, 10), note: 'Dividendos CEDEARs' });
        }
      }
    }
    const cryptoDate = at(m, 16, 22);
    if (cryptoDate && cash.crypto > 0) {
      buy(cryptoDate, 'crypto', back % 4 === 0 ? 'ETH' : 'BTC', cash.crypto * 0.98);
    }

    // ── Budgets: limits for spending categories, a target for savings
    const limits = {
      'Rent & Housing': 430000, 'Utilities & Bills': 65000, 'Internet & Phone': 28000, Subscriptions: 36000,
      'Taxes (Monotributo)': 61000, 'Gym & Sports': 34000, Insurance: 39000,
      'Food & Groceries': 260000, 'Dining Out': 100000, Transportation: 60000, Shopping: 120000,
      Entertainment: 45000, Healthcare: 40000, Travel: isTravelMonth ? 700000 : 0, Gifts: m.monthIndex === 11 ? 120000 : 20000,
      'Savings Transfer': 350000,
    };
    for (const [name, limit] of Object.entries(limits)) {
      if (limit > 0) budgets.push({ yearMonth: m.key, limit: round(n(limit), 1000), categoryId: C[name].id });
    }

    if (isLastMonth) {
      // Not yet categorized (shows in the "pending" drawer)
      add(at(m, Math.max(1, m.lastDay - 1), 18), n(23800), null, 'MercadoPago', { description: 'MERPAGO*KIOSCO24', isAutomatic: true });
      add(at(m, m.lastDay, 12), n(41500), null, 'Santander', { description: 'PAGO QR 458120', isAutomatic: true });
      // A savings transfer the email worker couldn't place (shows in Savings → assign)
      add(at(m, Math.max(1, m.lastDay - 2), 9), n(100000), 'Savings Transfer', 'Santander', { description: 'Transferencia a cuenta propia', isAutomatic: true });
    }
  }

  // 5. Persist: wallet transactions through the real ledger, the rest in bulk
  console.log(`💸 Creating ${txs.length} transactions...`);
  txs.sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const t of txs) await createTransactionWithBalance(prisma, t);
  await prisma.savingsMovement.createMany({ data: movements });
  await prisma.investmentTrade.createMany({ data: trades });
  await prisma.assetQuote.createMany({
    data: Object.entries(assets).map(([ticker, a]) => ({ ticker, price: round(a.price, a.price > 100000 ? 1000 : 10) })),
  });
  await prisma.budget.createMany({ data: budgets });

  // 6. Re-link preserved parser rules by name
  const walletsByName = Object.fromEntries(Object.entries(W).map(([k, v]) => [k, v.id]));
  let fully = 0;
  for (const r of oldRules) {
    const categoryId = r.category ? C[r.category.name]?.id ?? null : null;
    const walletId = r.wallet ? walletsByName[r.wallet.name] ?? null : null;
    if ((!r.category || categoryId) && (!r.wallet || walletId)) fully++;
    await prisma.parserRule.create({ data: { keyType: r.keyType, keyValue: r.keyValue, isMine: r.isMine, categoryId, walletId } });
  }

  // 7. Report
  const wallets = await prisma.wallet.findMany();
  console.log('✅ Demo data ready');
  console.log(`   ${txs.length} transactions · ${movements.length} savings movements · ${trades.length} trades · ${budgets.length} budgets`);
  console.log(`   Wallets: ${wallets.map((w) => `${w.name} ${Math.round(w.balance).toLocaleString('es-AR')}`).join(' · ')}`);
  console.log(`   Parser rules kept: ${oldRules.length} (${fully} fully re-linked; ${oldRules.length - fully} lost a category/wallet that no longer exists. Re-set them in Rules)`);
}

main()
  .catch((e) => {
    console.error('❌ Demo seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
