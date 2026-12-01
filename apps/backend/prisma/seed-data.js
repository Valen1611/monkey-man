/**
 * Default data for `seed.js` (fresh installs) and categories for `demo-seed.js` (demo dataset).
 */

const DEFAULT_WALLETS = [
  { name: 'Santander', balance: 0, color: '#dc2626' },
  { name: 'MercadoPago', balance: 0, color: '#2563eb' },
  { name: 'Cash', balance: 0, color: '#16a34a' },
];

// Also the names demo-seed.js generates transactions for
const DEMO_CATEGORIES = [
  // Income
  { name: 'Salary', color: '#16a34a', group: 'INCOME' },
  { name: 'Freelance & Side Income', color: '#0891b2', group: 'INCOME' },
  { name: 'Refunds & Other Income', color: '#65a30d', group: 'INCOME' },

  // Fixed Expenses
  { name: 'Rent & Housing', color: '#dc2626', group: 'FIXED' },
  { name: 'Utilities & Bills', color: '#2563eb', group: 'FIXED' },
  { name: 'Internet & Phone', color: '#0ea5e9', group: 'FIXED' },
  { name: 'Subscriptions', color: '#6366f1', group: 'FIXED' },
  { name: 'Taxes (Monotributo)', color: '#e11d48', group: 'FIXED' },
  { name: 'Gym & Sports', color: '#0d9488', group: 'FIXED' },
  { name: 'Insurance', color: '#475569', group: 'FIXED' },

  // Variable Expenses
  { name: 'Food & Groceries', color: '#f97316', group: 'VARIABLE' },
  { name: 'Dining Out', color: '#fb923c', group: 'VARIABLE' },
  { name: 'Transportation', color: '#ca8a04', group: 'VARIABLE' },
  { name: 'Shopping', color: '#db2777', group: 'VARIABLE' },
  { name: 'Entertainment', color: '#9333ea', group: 'VARIABLE' },
  { name: 'Healthcare', color: '#14b8a6', group: 'VARIABLE' },
  { name: 'Travel', color: '#0284c7', group: 'VARIABLE' },
  { name: 'Gifts', color: '#c026d3', group: 'VARIABLE' },

  // Savings (money moved into savings accounts; not spending)
  { name: 'Savings Transfer', color: '#0d9488', group: 'SAVINGS' },

  // Transfers between wallets
  { name: 'Internal Transfer', color: '#64748b', group: 'TRANSFER' },
];

// Optional personal overrides (gitignored): seed-data.local.js exporting DEFAULT_CATEGORIES
let local = {};
try {
  local = require('./seed-data.local');
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

module.exports = { DEFAULT_WALLETS, DEFAULT_CATEGORIES: DEMO_CATEGORIES, DEMO_CATEGORIES, ...local };
