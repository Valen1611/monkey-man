// Real listener + real (throwaway) SQLite + fake Gmail: the same email must never be imported twice.
const { execFileSync } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.TZ = 'America/Argentina/Buenos_Aires';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-'));
process.env.DATABASE_URL = `file:${path.join(dir, 'test.db')}`;
const root = path.join(__dirname, '../../..');
execFileSync(path.join(root, 'node_modules/.bin/prisma'), ['db', 'push', '--skip-generate'], { cwd: root, env: process.env, stdio: 'pipe' });

// Stub what isn't under test before the listener loads it
const stub = (rel, exports) => {
  const id = require.resolve(path.join(root, 'worker', rel));
  require.cache[id] = { id, filename: id, loaded: true, exports };
};
stub('gmail/dump.js', { dumpEmailToFile() {} });
stub('sources/index.js', {
  routingHeaders: () => ['From'],
  routeSource: () => ({ id: 'fake', parse: ({ messageId }) => ({ matched: true, amount: 100, description: messageId, occurredAt: '2026-12-01T01:30:00.000Z' }) }),
});
const { gmail, processNewMail, retryIfNeeded } = require('../listener');
const { prisma } = require('../logger');
const { setLastHistoryId, getLastHistoryId, getPendingIds } = require('../processed');
const { createTransactionWithBalance } = require('../../../src/lib/transactionOperations');
const { toStoredDate } = require('../../../src/lib/localDate');

const pause = () => new Promise((r) => setTimeout(r, 15));
let inbox = [];
let active = 0;
let maxActive = 0;
let failNext = false;
gmail.users.history.list = async () => {
  maxActive = Math.max(maxActive, ++active);
  await pause();
  active--;
  if (failNext) { failNext = false; throw new Error('boom'); }
  return { data: { historyId: '200', history: [{ messagesAdded: inbox.map((id) => ({ message: { id } })) }] } };
};
gmail.users.messages.list = async () => { labelScans++; throw new Error('label scan failed'); };
let failing = new Map(); // id -> error
let labelScans = 0;
gmail.users.messages.get = async ({ id }) => { await pause(); if (failing.has(id)) throw failing.get(id); return { data: { payload: { headers: [{ name: 'From', value: 'a@b.c' }] } } }; };

(async () => {
  const log = console.log;
  console.log = console.error = () => {};
  const ok = (m) => log(`  ✓ ${m}`);
  const w = await prisma.wallet.create({ data: { name: 'w', balance: 1000 } });
  const balance = async () => (await prisma.wallet.findUnique({ where: { id: w.id } })).balance;
  await setLastHistoryId(100);

  inbox = ['m1', 'm2', 'm3'];
  await Promise.all([processNewMail(null), processNewMail(150), processNewMail(160)]);
  assert.equal(await prisma.transaction.count(), 3);
  assert.equal(await balance(), 700);
  ok('catch-up and pushes at the same time import each email once');
  assert.equal(maxActive, 1);
  ok('syncs never overlap');

  const t = await prisma.transaction.findFirst({ where: { description: 'm1' } });
  assert.equal(t.date, '2026-11-30T22:30:00.000-03:00');
  ok('a late-night import keeps its local day and month');

  await assert.rejects(createTransactionWithBalance(prisma, { amount: 100, walletId: w.id, sourceMessageId: 'm1' }), (e) => e.code === 'P2002');
  assert.equal(await balance(), 700);
  ok('the database rejects a repeated email and the balance does not move');

  await prisma.syncState.deleteMany({ where: { serviceName: 'gmail:processedIds' } });
  await prisma.importedEmail.create({ data: { messageId: 'm4', transactionId: 'deleted' } });
  inbox = ['m4', 'm5'];
  await processNewMail(170);
  assert.equal(await prisma.transaction.count(), 4);
  assert.equal(await prisma.workerLog.count({ where: { message: { contains: 'm4' }, level: 'skip' } }), 1);
  ok('an already imported email is skipped and later ones still come in');

  failNext = true;
  inbox = ['m6'];
  await assert.rejects(processNewMail(180));
  await processNewMail(190);
  assert.equal(await prisma.transaction.count(), 5);
  ok('a failed sync does not block the next one');

  assert.equal(labelScans, 0);
  ok('a network error does not trigger the fallback that skips emails');

  const has = (d) => prisma.transaction.count({ where: { description: d } });
  inbox = ['bad', 'good'];
  failing.set('bad', new Error('getaddrinfo EAI_AGAIN'));
  await processNewMail(300);
  assert.deepEqual([await has('bad'), await has('good'), await getPendingIds()], [0, 1, ['bad']]);
  assert.ok((await getLastHistoryId()) >= 300);
  const saved = await prisma.syncState.findUnique({ where: { serviceName: 'gmail:pendingIds' } });
  assert.deepEqual(Object.keys(JSON.parse(saved.lastSync)), ['bad']);
  ok('a failed email is queued in the database and does not block the others');

  inbox = [];
  await retryIfNeeded();
  await retryIfNeeded();
  assert.equal(await prisma.workerLog.count({ where: { level: 'error', message: { contains: 'bad' } } }), 1);
  ok('repeating the same failure does not flood the log');

  failing.clear();
  await retryIfNeeded();
  await retryIfNeeded();
  assert.deepEqual([await has('bad'), await getPendingIds()], [1, []]);
  ok('it is imported, once, when it works again');

  failing.set('gone', Object.assign(new Error('Requested entity was not found.'), { code: 404 }));
  inbox = ['gone'];
  await processNewMail(310);
  assert.deepEqual(await getPendingIds(), []);
  ok('an email deleted from Gmail is not retried forever');

  inbox = ['nowallet'];
  await prisma.wallet.updateMany({ data: { isDeleted: true } });
  await processNewMail(320);
  assert.deepEqual([await has('nowallet'), await getPendingIds()], [0, ['nowallet']]);
  await prisma.wallet.updateMany({ data: { isDeleted: false } });
  await retryIfNeeded();
  assert.deepEqual([await has('nowallet'), await getPendingIds()], [1, []]);
  ok('an email with no wallet to go to waits for one');

  inbox = [];
  failNext = true;
  await assert.rejects(processNewMail(330));
  inbox = ['late'];
  await retryIfNeeded();
  assert.equal(await has('late'), 1);
  ok('a failed sync is retried without waiting for another email');

  assert.equal(toStoredDate('2026-12-01'), '2026-12-01');
  assert.equal(toStoredDate('2026-12-01T02:59:59.000Z').slice(0, 10), '2026-11-30');
  assert.equal(toStoredDate(toStoredDate('2026-12-01T02:59:59.000Z')), '2026-11-30T23:59:59.000-03:00');
  ok('date normalization');
  log('import tests OK');
  await prisma.$disconnect();
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { process.stderr.write(`  ✗ ${e.stack}\n`); fs.rmSync(dir, { recursive: true, force: true }); process.exit(1); });
