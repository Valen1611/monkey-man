"use client";

import { useState } from "react";
import { useAllocateSavings, useUnallocatedSavings } from "@/src/hooks/useSavings";
import type { SavingsAccount } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { ErrorText, inputClass } from "./ui";
import { localDay, parseDate } from "@/src/utils/dates";

/**
 * SAVINGS transactions that don't belong to an account yet (auto-ingested, or logged before
 * savings accounts existed). Assigning one also detaches it from any old "savings wallet".
 */
export default function UnallocatedPanel({ accounts }: { accounts: SavingsAccount[] }) {
  const { data: txs = [] } = useUnallocatedSavings();
  const allocate = useAllocateSavings();
  const [choice, setChoice] = useState<Record<string, string>>({});

  if (txs.length === 0) return null;

  return (
    <section className="p-5 rounded-2xl bg-surface aero-lg flex flex-col gap-4 border-amber-300/80">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-semibold text-gray-800">
            {txs.length} saving{txs.length === 1 ? "" : "s"} not assigned to an account
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            They already count as saved in your stats. Pick where each one went so account balances add up.
          </p>
        </div>
      </div>

      {accounts.length === 0 ? (
        <p className="text-sm text-gray-600">Create a savings account first, then assign these to it.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {txs.map((t) => {
            const selected = choice[t.id] ?? accounts[0].id;
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-3 p-3 rounded-2xl aero-in-sm">
                <div className="flex-1 min-w-[180px]">
                  <div className="text-sm font-medium text-gray-800 truncate">{t.description || t.category?.name || "Savings"}</div>
                  <div className="text-xs text-gray-500">
                    {localDay(parseDate(t.date))} · from {t.wallet?.name}
                    {t.toWallet ? ` → ${t.toWallet.name} (old savings wallet)` : ""}
                  </div>
                </div>
                <span className={`text-sm font-semibold tabular-nums ${t.amount >= 0 ? "text-teal-700" : "text-gray-700"}`}>
                  {t.amount < 0 ? "−" : ""}
                  {moneyFormat(Math.abs(t.amount))}
                </span>
                <select
                  className={`${inputClass} !w-auto !py-2 text-xs`}
                  value={selected}
                  onChange={(e) => setChoice((c) => ({ ...c, [t.id]: e.target.value }))}
                  aria-label="Savings account"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={allocate.isPending}
                  onClick={() => allocate.mutate({ transactionId: t.id, accountId: selected })}
                  className="px-3.5 py-2 rounded-xl bg-surface aero-sm text-xs font-semibold text-blue-600 transition-all disabled:opacity-50"
                >
                  Assign
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <ErrorText error={allocate.error} />
    </section>
  );
}
