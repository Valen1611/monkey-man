"use client";

import Link from "next/link";
import { ACCOUNT_KIND_LABEL, type SavingsAccount } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { GoalBar, KindIcon, signedMoney } from "./ui";

export default function AccountCard({ account }: { account: SavingsAccount }) {
  const growthPct = account.contributed > 0 ? (account.growth / account.contributed) * 100 : null;
  const investedShare = account.value > 0 ? Math.max(0, Math.min(account.invested / account.value, 1)) : 0;

  return (
    <Link
      href={`/savings/${account.id}`}
      className="group relative p-5 rounded-2xl bg-surface aero-lg transition-all flex flex-col gap-4 min-w-0 overflow-hidden"
    >
      {/* Identity stripe */}
      <span className="absolute left-0 top-5 bottom-5 w-[3px] rounded-full" style={{ backgroundColor: account.color }} aria-hidden />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl aero-in-sm flex items-center justify-center shrink-0">
            <KindIcon kind={account.kind} />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-gray-800 truncate">{account.name}</div>
            <div className="text-xs text-gray-500 truncate">
              {ACCOUNT_KIND_LABEL[account.kind]}
              {account.institution ? ` · ${account.institution}` : ""}
            </div>
          </div>
        </div>
        <span className="text-gray-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" aria-hidden>
          →
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Value</div>
          <div className="text-2xl font-semibold tracking-tight text-gray-900">{moneyFormat(account.value)}</div>
        </div>
        {account.growth !== 0 && (
          <div className={`text-right text-xs font-semibold ${account.growth >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
            {signedMoney(account.growth)}
            {growthPct !== null && <div className="font-medium opacity-80">{growthPct >= 0 ? "+" : ""}{growthPct.toFixed(1)}%</div>}
          </div>
        )}
      </div>

      {account.goal ? (
        <GoalBar goal={account.goal} color={account.color} />
      ) : (
        <div className="text-xs text-gray-500">No goal set</div>
      )}

      {account.invested > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex h-1.5 rounded-full overflow-hidden gap-[2px]">
            <span className="h-full rounded-full bg-slate-500 aero-fill" style={{ width: `${(1 - investedShare) * 100}%` }} />
            <span className="h-full rounded-full aero-fill" style={{ width: `${investedShare * 100}%`, backgroundColor: account.color }} />
          </div>
          <div className="flex justify-between text-[11px] text-gray-500 tabular-nums">
            <span>Cash {moneyFormat(account.cash)}</span>
            <span>Invested {moneyFormat(account.invested)}</span>
          </div>
        </div>
      )}
    </Link>
  );
}
