"use client";

import Link from "next/link";
import { useSavingsOverview } from "@/src/hooks/useSavings";
import { moneyFormat } from "@/src/utils/utils";
import { GoalBar } from "@/src/components/Savings/ui";

/** Home summary: savings shown as one number, kept apart from spendable wallets. */
export default function SavingsTile() {
  const { data } = useSavingsOverview();
  const accounts = data?.accounts ?? [];
  const totals = data?.totals;
  // Closest unfinished goal is the most motivating one to show
  const goalAccount = accounts
    .filter((a) => a.goal && !a.goal.isReached)
    .sort((a, b) => (b.goal!.progress ?? 0) - (a.goal!.progress ?? 0))[0];

  return (
    <Link
      href="/savings"
      className="group w-[340px] p-5 rounded-2xl bg-surface aero-lg transition-all flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl aero-in-sm flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/txn/savings.png" alt="" width={26} height={26} />
          </span>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Savings</div>
            <div className="font-display text-xl text-gray-800">{moneyFormat(totals?.value ?? 0)}</div>
          </div>
        </div>
        <span className="text-gray-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" aria-hidden>
          →
        </span>
      </div>

      {accounts.length === 0 ? (
        <p className="text-xs text-gray-500">Set up savings accounts and goals →</p>
      ) : goalAccount?.goal ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-gray-600 truncate">{goalAccount.name}</span>
          <GoalBar goal={goalAccount.goal} color={goalAccount.color} compact />
        </div>
      ) : (
        <p className="text-xs text-gray-500">
          {accounts.length} account{accounts.length === 1 ? "" : "s"}
          {totals && totals.growth !== 0 ? ` · growth ${totals.growth > 0 ? "+" : "−"}${moneyFormat(Math.abs(totals.growth))}` : ""}
        </p>
      )}

      {totals && totals.unallocatedCount > 0 && (
        <span className="text-[11px] font-semibold text-amber-700">
          {totals.unallocatedCount} saving{totals.unallocatedCount === 1 ? "" : "s"} to assign
        </span>
      )}
    </Link>
  );
}
