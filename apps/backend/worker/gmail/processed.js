const { PrismaClient } = require('@prisma/client');

const GMAIL_SERVICE = 'gmail';
const HISTORY_KEY = 'lastHistoryId';
const IDS_KEY = 'processedIds';
const PENDING_KEY = 'pendingIds'; // emails that failed and must be retried
const WATCH_EXPIRATION_KEY = 'watchExpiration';

const prisma = new PrismaClient();

// In-memory cache so we don't hit SQLite on every message
let state = null;

async function loadState() {
  if (state) return state;

  state = { ids: new Set(), pending: new Map(), lastHistoryId: null };

  try {
    // Load processed message IDs from SyncState
    const idsRecord = await prisma.syncState.findUnique({ where: { serviceName: `${GMAIL_SERVICE}:${IDS_KEY}` } });
    if (idsRecord) {
      try {
        const parsed = JSON.parse(idsRecord.lastSync);
        if (Array.isArray(parsed)) parsed.forEach((id) => state.ids.add(id));
      } catch { /* ignore malformed */ }
    }

    const pendingRecord = await prisma.syncState.findUnique({ where: { serviceName: `${GMAIL_SERVICE}:${PENDING_KEY}` } });
    if (pendingRecord) {
      try {
        state.pending = new Map(Object.entries(JSON.parse(pendingRecord.lastSync)));
      } catch { /* ignore malformed */ }
    }

    // Load last history ID from SyncState
    const histRecord = await prisma.syncState.findUnique({ where: { serviceName: `${GMAIL_SERVICE}:${HISTORY_KEY}` } });
    if (histRecord) {
      const n = Number(histRecord.lastSync);
      if (Number.isFinite(n) && n > 0) state.lastHistoryId = n;
    }
  } catch (e) {
    console.error('⚠️ [Dedup] Failed to load state from DB:', e.message);
  }

  // Seed from existing dumps as a fallback migration path
  const fs = require('fs');
  const path = require('path');
  const dumpDir = path.join(__dirname, '..', '..', 'dumps');
  if (fs.existsSync(dumpDir)) {
    for (const file of fs.readdirSync(dumpDir)) {
      if (file.endsWith('.txt')) state.ids.add(file.slice(0, -4));
    }
  }

  console.log(`♻️ [Dedup] ${state.ids.size} message ID(s) already processed.`);
  return state;
}

async function persistIds() {
  try {
    await loadState();
    await prisma.syncState.upsert({
      where: { serviceName: `${GMAIL_SERVICE}:${IDS_KEY}` },
      update: { lastSync: JSON.stringify([...state.ids]) },
      create: { serviceName: `${GMAIL_SERVICE}:${IDS_KEY}`, lastSync: JSON.stringify([...state.ids]) },
    });
  } catch (e) {
    console.error('⚠️ [Dedup] Failed to persist processed IDs:', e.message);
  }
}

async function persistHistoryId() {
  try {
    await loadState();
    await prisma.syncState.upsert({
      where: { serviceName: `${GMAIL_SERVICE}:${HISTORY_KEY}` },
      update: { lastSync: String(state.lastHistoryId) },
      create: { serviceName: `${GMAIL_SERVICE}:${HISTORY_KEY}`, lastSync: String(state.lastHistoryId) },
    });
  } catch (e) {
    console.error('⚠️ [Dedup] Failed to persist history ID:', e.message);
  }
}

async function persistPending() {
  const lastSync = JSON.stringify(Object.fromEntries(state.pending));
  const serviceName = `${GMAIL_SERVICE}:${PENDING_KEY}`;
  // Errors propagate: if this can't be saved, the history cursor must not advance
  await prisma.syncState.upsert({ where: { serviceName }, update: { lastSync }, create: { serviceName, lastSync } });
}

async function getPendingIds() {
  return [...(await loadState()).pending.keys()];
}

/** Queues an email for retry. Returns false when it was already queued with the same error. */
async function addPending(id, error) {
  const { pending } = await loadState();
  if (pending.get(id) === error) return false;
  pending.set(id, error);
  await persistPending();
  return true;
}

async function removePending(id) {
  if ((await loadState()).pending.delete(id)) await persistPending();
}

async function isProcessed(id) {
  return (await loadState()).ids.has(id);
}

async function markProcessed(id) {
  (await loadState()).ids.add(id);
  await persistIds();
}

async function getLastHistoryId() {
  return (await loadState()).lastHistoryId;
}

async function setLastHistoryId(id) {
  if (typeof id === 'number' && id > 0) {
    (await loadState()).lastHistoryId = id;
    await persistHistoryId();
  }
}

async function getWatchExpiration() {
  try {
    const record = await prisma.syncState.findUnique({
      where: { serviceName: `${GMAIL_SERVICE}:${WATCH_EXPIRATION_KEY}` }
    });
    if (record && record.lastSync) {
      const n = Number(record.lastSync);
      return Number.isFinite(n) ? n : null;
    }
  } catch (e) {
    console.error('⚠️ [Dedup] Failed to get watch expiration:', e.message);
  }
  return null;
}

async function setWatchExpiration(expiration) {
  const n = Number(expiration);
  if (Number.isFinite(n) && n > 0) {
    try {
      await prisma.syncState.upsert({
        where: { serviceName: `${GMAIL_SERVICE}:${WATCH_EXPIRATION_KEY}` },
        update: { lastSync: String(n) },
        create: { serviceName: `${GMAIL_SERVICE}:${WATCH_EXPIRATION_KEY}`, lastSync: String(n) },
      });
    } catch (e) {
      console.error('⚠️ [Dedup] Failed to persist watch expiration:', e.message);
    }
  }
}

module.exports = {
  getPendingIds,
  addPending,
  removePending,
  isProcessed,
  markProcessed,
  getLastHistoryId,
  setLastHistoryId,
  getWatchExpiration,
  setWatchExpiration
};
