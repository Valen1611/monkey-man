/** Snapshots the DB in DATABASE_URL (absolute file: path) to ./backups beside it. Keeps the newest 30. */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const db = (process.env.DATABASE_URL || '').replace(/^file:/, '');
if (!path.isAbsolute(db)) throw new Error('backup: DATABASE_URL must be an absolute file: path');
if (!fs.existsSync(db)) {
  console.log('No database yet, nothing to back up.');
  process.exit(0);
}

const dir = path.join(path.dirname(db), 'backups');
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `monkey-man.${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const conn = new DatabaseSync(db);
conn.prepare('VACUUM INTO ?').run(out); // consistent even with writers attached
conn.close();
console.log(`Backed up to ${out}`);

const old = fs.readdirSync(dir).filter((f) => /^monkey-man\.\d{4}-.*\.db$/.test(f)).sort().slice(0, -30);
for (const f of old) fs.unlinkSync(path.join(dir, f));
