"use client";

import { useState } from "react";
import Link from "next/link";
import { useSavingsOverview } from "@/src/hooks/useSavings";
import AccountCard from "@/src/components/Savings/AccountCard";
import UnallocatedPanel from "@/src/components/Savings/UnallocatedPanel";
import { AccountFormModal } from "@/src/components/Savings/modals";
import { PrimaryButton, SAVINGS_COLOR, signedMoney } from "@/src/components/Savings/ui";
import { moneyFormat } from "@/src/utils/utils";

export default function SavingsPage() {
  const { data, isLoading, error } = useSavingsOverview();
  const [creating, setCreating] = useState(false);
  const accounts = data?.accounts ?? [];
  const totals = data?.totals;
  const growthPct = totals && totals.contributed > 0 ? (totals.growth / totals.contributed) * 100 : null;
  const investedShare = totals && totals.value > 0 ? Math.max(0, Math.min(totals.invested / totals.value, 1)) : 0;

  return (
    <div className="flex-1 w-full max-w-[1300px] mx-auto px-4 md:px-6 pt-8 pb-16 flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl on-glass">Savings</h1>
          <p className="text-sm on-glass mt-1.5">Your savings accounts, goals and investments</p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/stats" className="text-xs font-semibold on-glass hover:underline px-3 py-2">
            Savings stats →
          </Link>
          <PrimaryButton type="button" tone="teal" onClick={() => setCreating(true)}>
            + New account
          </PrimaryButton>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 rounded-2xl aero-xl text-center text-sm text-gray-500">Loading savings…</div>
      ) : error ? (
        <div className="p-12 rounded-2xl aero-xl text-center text-sm text-rose-700">{(error as Error).message}</div>
      ) : (
        <>
          {/* Portfolio summary */}
          {totals && accounts.length > 0 && (
            <section className="p-6 rounded-2xl bg-surface aero-xl grid grid-cols-1 md:grid-cols-[1.3fr_1fr_1fr] gap-6 items-center">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Total saved value</div>
                <div className="text-4xl font-semibold tracking-tight text-gray-900 mt-1">{moneyFormat(totals.value)}</div>
                <div className="text-xs text-gray-500 mt-1">
                  across {accounts.length} account{accounts.length === 1 ? "" : "s"}
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">You put in</span>
                  <span className="font-semibold text-gray-800 tabular-nums">{moneyFormat(totals.contributed)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Growth</span>
                  <span className={`font-semibold tabular-nums ${totals.growth >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {signedMoney(totals.growth)}
                    {growthPct !== null && <span className="ml-1.5 text-xs font-medium opacity-80">({growthPct >= 0 ? "+" : ""}{growthPct.toFixed(1)}%)</span>}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex h-2.5 rounded-full overflow-hidden gap-[2px] aero-in-sm p-[2px]">
                  <span className="h-full rounded-full bg-slate-500 aero-fill" style={{ width: `${(1 - investedShare) * 100}%` }} />
                  {investedShare > 0 && <span className="h-full rounded-full aero-fill" style={{ width: `${investedShare * 100}%`, backgroundColor: SAVINGS_COLOR }} />}
                </div>
                <div className="flex justify-between text-xs text-gray-600 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[2px] bg-slate-500" /> Cash {moneyFormat(totals.cash)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: SAVINGS_COLOR }} /> Invested {moneyFormat(totals.invested)}
                  </span>
                </div>
              </div>
            </section>
          )}

          <UnallocatedPanel accounts={accounts} />

          {accounts.length === 0 ? (
            <section className="p-10 rounded-2xl bg-surface aero-xl flex flex-col items-center text-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/savings/savings.png" alt="" width={64} height={64} />
              <div>
                <h2 className="font-display text-lg text-gray-800">Start tracking your savings</h2>
                <p className="text-sm text-gray-500 mt-2 max-w-md">
                  Add each place you keep savings: a bank savings account, a fixed-term deposit, a broker or a crypto exchange. Then set goals and log what you buy and sell.
                </p>
              </div>
              <PrimaryButton type="button" tone="teal" onClick={() => setCreating(true)}>
                Create your first account
              </PrimaryButton>
            </section>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {accounts.map((a) => (
                <AccountCard key={a.id} account={a} />
              ))}
            </div>
          )}
        </>
      )}

      {creating && <AccountFormModal open onClose={() => setCreating(false)} />}
    </div>
  );
}
