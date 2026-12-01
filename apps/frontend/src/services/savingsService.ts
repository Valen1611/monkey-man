import { apiFetch } from '@/src/lib/api';
import type { Transaction } from '@/src/services/transactionService';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:7070';
const BASE = `${API_URL}/api/savings`;

export type AccountKind = 'SAVINGS' | 'FIXED_TERM' | 'INVESTMENT' | 'CRYPTO' | 'OTHER';
export type AssetType = 'STOCK' | 'CEDEAR' | 'BOND' | 'ETF' | 'FUND' | 'CRYPTO' | 'OTHER';
export type MovementType = 'OPENING' | 'YIELD' | 'ADJUSTMENT';
export type ActivityKind = 'DEPOSIT' | 'WITHDRAWAL' | MovementType | 'BUY' | 'SELL';

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
    SAVINGS: 'Savings',
    FIXED_TERM: 'Fixed-term deposit',
    INVESTMENT: 'Investments',
    CRYPTO: 'Crypto',
    OTHER: 'Other',
};

export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
    STOCK: 'Stock',
    CEDEAR: 'CEDEAR',
    BOND: 'Bond',
    ETF: 'ETF',
    FUND: 'Fund (FCI)',
    CRYPTO: 'Crypto',
    OTHER: 'Other',
};

export interface Holding {
    ticker: string;
    assetType: AssetType;
    assetName: string | null;
    quantity: number;
    avgCost: number;
    costBasis: number;
    price: number | null;
    priceUpdatedAt: string | null;
    marketValue: number;
    unrealized: number;
    realized: number;
}

export interface GoalStatus {
    target: number;
    progress: number;
    remaining: number;
    monthsLeft: number | null;
    monthlyNeeded: number | null;
    isReached: boolean;
    isOverdue: boolean;
}

export interface SavingsAccount {
    id: string;
    name: string;
    color: string;
    kind: AccountKind;
    institution: string | null;
    goalAmount: number | null;
    goalDate: string | null;
    notes: string | null;
    isArchived: boolean;
    createdAt: string;
    cash: number;
    invested: number;
    value: number;
    contributed: number;
    growth: number;
    yieldTotal: number;
    realized: number;
    unrealized: number;
    goal: GoalStatus | null;
    holdings: Holding[];
}

export interface SavingsOverview {
    accounts: SavingsAccount[];
    totals: {
        value: number;
        contributed: number;
        growth: number;
        cash: number;
        invested: number;
        unallocatedAmount: number;
        unallocatedCount: number;
    };
}

export interface ActivityItem {
    id: string;
    source: 'transaction' | 'movement' | 'trade';
    kind: ActivityKind;
    date: string;
    cashEffect: number;
    note: string | null;
    wallet?: { id: string; name: string; color: string };
    trade?: { ticker: string; assetType: AssetType; assetName: string | null; quantity: number; price: number; fees: number };
}

export interface SavingsAccountDetail {
    account: SavingsAccount;
    activity: ActivityItem[];
}

export interface SavingsStats {
    months: { month: string; saved: number; deposits: number; withdrawals: number; income: number; target: number }[];
    periodSaved: number;
    periodIncome: number;
    savingsRate: number | null;
    allTimeSaved: number;
    portfolioValue: number;
    portfolioGrowth: number;
}

export interface AccountInput {
    name: string;
    kind: AccountKind;
    color: string;
    institution?: string;
    goalAmount?: number | null;
    goalDate?: string | null;
    notes?: string;
    openingBalance?: number;
}

export interface TradeInput {
    accountId: string;
    side: 'BUY' | 'SELL';
    assetType: AssetType;
    ticker: string;
    assetName?: string;
    quantity: number;
    price: number;
    fees?: number;
    date: string;
    note?: string;
}

async function json<T>(res: Response, fallback: string): Promise<T> {
    if (res.status === 204) return undefined as T;
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || fallback);
    return body as T;
}

const send = (url: string, method: string, body?: unknown) =>
    apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

export const savingsService = {
    overview: async () => json<SavingsOverview>(await apiFetch(`${BASE}/accounts`), 'Failed to load savings'),
    account: async (id: string) => json<SavingsAccountDetail>(await apiFetch(`${BASE}/accounts/${id}`), 'Failed to load account'),
    createAccount: async (data: AccountInput) => json<SavingsAccount>(await send(`${BASE}/accounts`, 'POST', data), 'Failed to create account'),
    updateAccount: async ({ id, ...data }: Partial<AccountInput> & { id: string; isArchived?: boolean }) =>
        json<SavingsAccount>(await send(`${BASE}/accounts/${id}`, 'PUT', data), 'Failed to update account'),
    deleteAccount: async (id: string) => json<{ deleted?: boolean; archived?: boolean }>(await send(`${BASE}/accounts/${id}`, 'DELETE'), 'Failed to remove account'),
    transfer: async ({ accountId, ...data }: { accountId: string; direction: 'deposit' | 'withdraw'; walletId: string; amount: number; date: string; note?: string }) =>
        json<Transaction>(await send(`${BASE}/accounts/${accountId}/transfer`, 'POST', data), 'Failed to move money'),
    addMovement: async (data: { accountId: string; type: MovementType; amount: number; date: string; note?: string }) =>
        json(await send(`${BASE}/movements`, 'POST', data), 'Failed to record movement'),
    deleteMovement: async (id: string) => json(await send(`${BASE}/movements/${id}`, 'DELETE'), 'Failed to delete movement'),
    addTrade: async (data: TradeInput) => json(await send(`${BASE}/trades`, 'POST', data), 'Failed to log trade'),
    deleteTrade: async (id: string) => json(await send(`${BASE}/trades/${id}`, 'DELETE'), 'Failed to delete trade'),
    setQuote: async (data: { ticker: string; price: number }) => json(await send(`${BASE}/quotes`, 'PUT', data), 'Failed to update price'),
    unallocated: async () => json<Transaction[]>(await apiFetch(`${BASE}/unallocated`), 'Failed to load unallocated savings'),
    stats: async (months: number) => json<SavingsStats>(await apiFetch(`${API_URL}/api/stats/savings?months=${months}`), 'Failed to load savings stats'),
};
