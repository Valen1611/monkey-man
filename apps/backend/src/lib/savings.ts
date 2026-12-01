/**
 * Savings domain logic: account valuation, holdings, goal pacing.
 *
 * An account's money is tracked in two buckets:
 *   cash     = linked SAVINGS transactions (signed) + movements (opening, yield, adjustments)
 *              − buys (qty·price + fees) + sells (qty·price − fees)
 *   holdings = per-ticker positions from trades, valued at the latest AssetQuote
 *              (falls back to average cost when no quote has been entered)
 *
 *   value       = cash + holdings market value
 *   contributed = linked transactions + OPENING movements (money *you* put in, net)
 *   growth      = value − contributed (yield + realized + unrealized market result)
 */
import type { AssetQuote, InvestmentTrade, SavingsAccount, SavingsMovement, Transaction } from '@prisma/client';

export const ACCOUNT_KINDS = ['SAVINGS', 'FIXED_TERM', 'INVESTMENT', 'CRYPTO', 'OTHER'] as const;
export const MOVEMENT_TYPES = ['OPENING', 'YIELD', 'ADJUSTMENT'] as const;
export const ASSET_TYPES = ['STOCK', 'CEDEAR', 'BOND', 'ETF', 'FUND', 'CRYPTO', 'OTHER'] as const;
export const TRADE_SIDES = ['BUY', 'SELL'] as const;

export interface Holding {
  ticker: string;
  assetType: string;
  assetName: string | null;
  quantity: number;
  avgCost: number; // per unit, fees included
  costBasis: number; // quantity × avgCost
  price: number | null; // latest quote, null if never entered
  priceUpdatedAt: string | null;
  marketValue: number; // quantity × (price ?? avgCost)
  unrealized: number; // marketValue − costBasis
  realized: number; // from sells
}

export interface AccountSummary {
  id: string;
  name: string;
  color: string;
  kind: string;
  institution: string | null;
  goalAmount: number | null;
  goalDate: string | null;
  notes: string | null;
  isArchived: boolean;
  createdAt: string;
  cash: number;
  invested: number; // holdings market value
  value: number;
  contributed: number;
  growth: number;
  yieldTotal: number;
  realized: number;
  unrealized: number;
  goal: GoalStatus | null;
  holdings: Holding[];
}

export interface GoalStatus {
  target: number;
  progress: number; // 0–1+ (value / target)
  remaining: number;
  monthsLeft: number | null;
  monthlyNeeded: number | null; // to hit target by goalDate at current value
  isReached: boolean;
  isOverdue: boolean;
}

const EPS = 1e-9;

/** Average-cost position building, in chronological order. */
export function buildHoldings(trades: InvestmentTrade[], quotes: Map<string, AssetQuote>): Holding[] {
  const sorted = [...trades].sort((a, b) => (a.date === b.date ? a.createdAt.getTime() - b.createdAt.getTime() : a.date < b.date ? -1 : 1));
  const map = new Map<string, Omit<Holding, 'price' | 'priceUpdatedAt' | 'marketValue' | 'unrealized' | 'costBasis'>>();

  for (const t of sorted) {
    const h = map.get(t.ticker) ?? {
      ticker: t.ticker,
      assetType: t.assetType,
      assetName: t.assetName,
      quantity: 0,
      avgCost: 0,
      realized: 0,
    };
    if (t.assetName) h.assetName = t.assetName;
    if (t.side === 'BUY') {
      const newQty = h.quantity + t.quantity;
      h.avgCost = newQty > EPS ? (h.avgCost * h.quantity + t.quantity * t.price + t.fees) / newQty : 0;
      h.quantity = newQty;
    } else {
      h.realized += t.quantity * (t.price - h.avgCost) - t.fees;
      h.quantity -= t.quantity;
      if (h.quantity <= EPS) {
        h.quantity = 0;
        h.avgCost = 0;
      }
    }
    map.set(t.ticker, h);
  }

  return [...map.values()]
    .map((h) => {
      const q = quotes.get(h.ticker);
      const price = q ? q.price : null;
      const costBasis = h.quantity * h.avgCost;
      const marketValue = h.quantity * (price ?? h.avgCost);
      return {
        ...h,
        costBasis,
        price,
        priceUpdatedAt: q ? q.updatedAt.toISOString() : null,
        marketValue,
        unrealized: marketValue - costBasis,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);
}

export function tradeCashEffect(t: Pick<InvestmentTrade, 'side' | 'quantity' | 'price' | 'fees'>): number {
  const gross = t.quantity * t.price;
  return t.side === 'BUY' ? -(gross + t.fees) : gross - t.fees;
}

function monthsBetween(fromIso: string, toYmd: string): number {
  const a = new Date(fromIso);
  const b = new Date(toYmd + 'T00:00:00');
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

export function goalStatus(account: SavingsAccount, value: number, now = new Date()): GoalStatus | null {
  if (!account.goalAmount || account.goalAmount <= 0) return null;
  const target = account.goalAmount;
  const remaining = Math.max(target - value, 0);
  const isReached = value >= target;
  let monthsLeft: number | null = null;
  let monthlyNeeded: number | null = null;
  let isOverdue = false;
  if (account.goalDate) {
    monthsLeft = monthsBetween(now.toISOString(), account.goalDate);
    isOverdue = !isReached && new Date(account.goalDate + 'T23:59:59') < now;
    monthlyNeeded = isReached ? 0 : remaining / Math.max(monthsLeft, 1);
  }
  return { target, progress: value / target, remaining, monthsLeft, monthlyNeeded, isReached, isOverdue };
}

export function summarizeAccount(
  account: SavingsAccount,
  transactions: Pick<Transaction, 'amount'>[],
  movements: SavingsMovement[],
  trades: InvestmentTrade[],
  quotes: Map<string, AssetQuote>
): AccountSummary {
  const fromWallets = transactions.reduce((a, t) => a + t.amount, 0);
  const opening = movements.filter((m) => m.type === 'OPENING').reduce((a, m) => a + m.amount, 0);
  const yieldTotal = movements.filter((m) => m.type === 'YIELD').reduce((a, m) => a + m.amount, 0);
  const adjustments = movements.filter((m) => m.type === 'ADJUSTMENT').reduce((a, m) => a + m.amount, 0);
  const tradeCash = trades.reduce((a, t) => a + tradeCashEffect(t), 0);

  const holdings = buildHoldings(trades, quotes);
  const invested = holdings.reduce((a, h) => a + h.marketValue, 0);
  const cash = fromWallets + opening + yieldTotal + adjustments + tradeCash;
  const value = cash + invested;
  const contributed = fromWallets + opening;

  return {
    id: account.id,
    name: account.name,
    color: account.color,
    kind: account.kind,
    institution: account.institution,
    goalAmount: account.goalAmount,
    goalDate: account.goalDate,
    notes: account.notes,
    isArchived: account.isArchived,
    createdAt: account.createdAt.toISOString(),
    cash,
    invested,
    value,
    contributed,
    growth: value - contributed,
    yieldTotal,
    realized: holdings.reduce((a, h) => a + h.realized, 0),
    unrealized: holdings.reduce((a, h) => a + h.unrealized, 0),
    goal: goalStatus(account, value),
    holdings,
  };
}

export function normalizeTicker(t: unknown): string {
  return String(t ?? '').trim().toUpperCase();
}

export function isYmd(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

/** Finds the SAVINGS category used for deposits made from the Savings screen, creating it if needed. */
export async function ensureSavingsCategory(prisma: import('@prisma/client').PrismaClient) {
  const existing = await prisma.category.findFirst({ where: { group: 'SAVINGS' }, orderBy: { name: 'asc' } });
  if (existing) return existing;
  return prisma.category.create({ data: { name: 'Savings Transfer', color: '#059669', group: 'SAVINGS' } });
}

/** Loads every non-archived (or all) account with what's needed to summarize it. */
export async function loadAccountSummaries(
  prisma: import('@prisma/client').PrismaClient,
  { includeArchived = false, id }: { includeArchived?: boolean; id?: string } = {}
): Promise<AccountSummary[]> {
  const accounts = await prisma.savingsAccount.findMany({
    where: { ...(id ? { id } : {}), ...(includeArchived || id ? {} : { isArchived: false }) },
    include: {
      transactions: { select: { amount: true } },
      movements: true,
      trades: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  const tickers = [...new Set(accounts.flatMap((a) => a.trades.map((t) => t.ticker)))];
  const quoteRows = tickers.length ? await prisma.assetQuote.findMany({ where: { ticker: { in: tickers } } }) : [];
  const quotes = new Map(quoteRows.map((q) => [q.ticker, q]));
  return accounts.map((a) => summarizeAccount(a, a.transactions, a.movements, a.trades, quotes));
}
