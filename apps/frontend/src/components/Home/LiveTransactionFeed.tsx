"use client";

import { useState } from "react";
import { useTransactions, useUpdateTransaction } from "@/src/hooks/useTransactions";
import { useCategories, Category } from "@/src/hooks/useCategories";
import { Transaction } from "@/src/services/transactionService";
import TransactionCard from "@/src/components/TransactionCard";

const FEED_LIMIT = 30;

const isUncategorized = (tx: Transaction) => !tx.categoryId || !tx.category;

// Owns its mutation so several cards can be categorized at once without sharing pending/error state
function FeedItem({ transaction, categories }: { transaction: Transaction; categories: Category[] }) {
    const { mutate, isPending, isError } = useUpdateTransaction();

    return (
        <div className="shrink-0">
            <TransactionCard
                transaction={transaction}
                categories={categories}
                onAssignCategory={(id, categoryId) => mutate({ id, updates: { categoryId } })}
                isUpdatingCategory={isPending}
            />
            {isError && (
                <p role="alert" className="mt-1.5 px-3 text-[11px] font-semibold text-rose-600">
                    Couldn&apos;t save the category. Try again.
                </p>
            )}
        </div>
    );
}

export default function LiveTransactionFeed({ onAddTransaction }: { onAddTransaction?: () => void }) {
    const { data: transactions = [], isLoading } = useTransactions({
        refetchInterval: 3000 // Poll every 3 seconds
    });

    const { data: categories = [] } = useCategories();
    const [onlyUncategorized, setOnlyUncategorized] = useState(false);

    // The filter covers the whole history, so older pending ones stay reachable
    const uncategorized = transactions.filter(isUncategorized);
    const visibleTransactions = onlyUncategorized ? uncategorized : transactions.slice(0, FEED_LIMIT);

    return (
        <div className="w-full h-full p-5 rounded-2xl bg-surface aero-xl flex flex-col min-h-0">
            <div className="flex justify-between items-center gap-2 mb-4 sm:px-1">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                    </span>
                    <h3 className="font-display text-base text-gray-800 whitespace-nowrap">Live Feed</h3>
                    {!onlyUncategorized && visibleTransactions.length > 0 && (
                        <span className="hidden sm:inline text-[11px] font-semibold text-gray-500 tabular-nums">
                            {visibleTransactions.length}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                    <button
                        onClick={() => setOnlyUncategorized((v) => !v)}
                        aria-pressed={onlyUncategorized}
                        className={`h-8 px-3 rounded-xl bg-surface text-xs font-bold transition-all flex items-center gap-1.5 ${
                            onlyUncategorized ? "aero-in-sm text-amber-600" : "aero-sm text-gray-600"
                        }`}
                        title={onlyUncategorized ? "Show all transactions" : "Show only transactions without a category"}
                    >
                        <span>No category</span>
                        {uncategorized.length > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] tabular-nums flex items-center justify-center">
                                {uncategorized.length}
                            </span>
                        )}
                    </button>
                    {onAddTransaction && (
                        <button
                            onClick={onAddTransaction}
                            className="h-8 px-3 rounded-xl bg-surface aero-sm text-xs font-bold text-blue-600 transition-all flex items-center gap-1"
                            title="Add transaction (Hotkey: N)"
                        >
                            <span className="text-base leading-none">+</span>
                            <span>Add</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Recessed well that holds the scrolling list */}
            <div className="flex-1 min-h-0 rounded-2xl aero-in p-2">
                {isLoading ? (
                    <div className="h-full flex items-center justify-center text-sm text-gray-500">Loading…</div>
                ) : visibleTransactions.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-gray-400 font-semibold">
                        {onlyUncategorized ? "Everything has a category." : "No transactions yet."}
                    </div>
                ) : (
                    <div className="h-full overflow-y-auto custom-scrollbar fade-bottom flex flex-col gap-2.5 p-1.5 pb-24">
                        {visibleTransactions.map((tx) => (
                            <FeedItem key={tx.id} transaction={tx} categories={categories} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
