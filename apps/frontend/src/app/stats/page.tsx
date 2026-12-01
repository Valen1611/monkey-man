"use client";

import { useMemo, useState } from "react";
import { useBudgetHistory, useMonthlyExpenses } from "@/src/hooks/useStats";
import { Segmented, StatTile, moneyFormat, monthLong } from "@/src/components/Stats/shared";
import CashFlowChart, { CashFlowRow } from "@/src/components/Stats/CashFlowChart";
import CompositionChart, { CompositionRow } from "@/src/components/Stats/CompositionChart";
import ComplianceChart from "@/src/components/Stats/ComplianceChart";
import CategoryRankings from "@/src/components/Stats/CategoryRankings";
import CategoryHeatmap from "@/src/components/Stats/CategoryHeatmap";
import SavingsChart from "@/src/components/Stats/SavingsChart";
import { useSavingsStats } from "@/src/hooks/useSavings";

const RANGES = [
  { value: 6, label: "6M" },
  { value: 12, label: "12M" },
  { value: 24, label: "24M" },
];

export default function StatsPage() {
  const [range, setRange] = useState(12);

  const expensesQ = useMonthlyExpenses(range);
  const historyQ = useBudgetHistory(range);
  const savingsQ = useSavingsStats(range);
  const expenses = useMemo(() => expensesQ.data ?? [], [expensesQ.data]);
  const history = useMemo(() => historyQ.data ?? [], [historyQ.data]);
  const isFirstLoad = (expensesQ.isLoading && !expensesQ.data) || (historyQ.isLoading && !historyQ.data);
  const isRefetching = expensesQ.isPlaceholderData || historyQ.isPlaceholderData || savingsQ.isPlaceholderData;

  const { cashFlow, composition, kpis } = useMemo(() => {
    // e.total is spending only (fixed + variable); savings is its own flow
    const cashFlow: CashFlowRow[] = expenses.map((e) => {
      const income = e.byGroup?.INCOME ?? 0;
      const saved = e.byGroup?.SAVINGS ?? 0;
      return { month: e.month, income, expenses: e.total, saved, net: income - e.total - saved };
    });
    const composition: CompositionRow[] = expenses.map((e) => ({
      month: e.month,
      FIXED: e.byGroup?.FIXED ?? 0,
      VARIABLE: e.byGroup?.VARIABLE ?? 0,
    }));

    // Averages use months with any activity, so a young dataset isn't diluted by empty months
    const active = cashFlow.filter((r) => r.income > 0 || r.expenses > 0 || r.saved !== 0);
    const n = active.length || 1;
    const totalIncome = active.reduce((a, r) => a + r.income, 0);
    const totalSpend = active.reduce((a, r) => a + r.expenses, 0);
    const totalSaved = active.reduce((a, r) => a + r.saved, 0);
    const savedRate = totalIncome > 0 ? Math.round((totalSaved / totalIncome) * 100) : null;
    const peak = active.reduce<CashFlowRow | null>((p, r) => (!p || r.expenses > p.expenses ? r : p), null);

    const budgeted = history.filter((m) => m.totalExpenseLimit > 0);
    const onTrack = budgeted.filter((m) => m.status !== "over").length;

    return {
      cashFlow,
      composition,
      kpis: {
        activeMonths: active.length,
        avgSpend: totalSpend / n,
        avgIncome: totalIncome / n,
        savedRate,
        avgSaved: totalSaved / n,
        peak,
        onTrack,
        budgetedMonths: budgeted.length,
      },
    };
  }, [expenses, history]);

  return (
    <div className="flex-1 w-full max-w-[1500px] mx-auto px-4 md:px-6 pt-8 pb-16 flex flex-col gap-8">
      {/* Page header + the one filter that scopes everything below */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl on-glass">Stats</h1>
          <p className="text-sm on-glass mt-1.5">Long-term view of cash flow, spending habits and budget discipline</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider on-glass">Period</span>
          <Segmented value={range} onChange={setRange} options={RANGES} />
        </div>
      </div>

      {isFirstLoad ? (
        <div className="p-12 rounded-2xl aero-xl text-center text-sm text-gray-500">Crunching numbers…</div>
      ) : (
        <div className={`flex flex-col gap-8 transition-opacity ${isRefetching ? "opacity-60" : ""}`}>
          {/* KPI row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
            <StatTile
              label="Avg. monthly spending"
              value={moneyFormat(Math.round(kpis.avgSpend))}
              hint={kpis.peak ? `Peak: ${monthLong(kpis.peak.month)} · ${moneyFormat(kpis.peak.expenses)}` : "No spending yet"}
            />
            <StatTile
              label="Avg. monthly income"
              value={moneyFormat(Math.round(kpis.avgIncome))}
              hint={`Over ${kpis.activeMonths} active ${kpis.activeMonths === 1 ? "month" : "months"}`}
            />
            <StatTile
              label="Savings rate"
              value={kpis.savedRate === null ? "—" : `${kpis.savedRate}%`}
              tone={kpis.savedRate === null ? "default" : kpis.savedRate > 0 ? "good" : kpis.savedRate < 0 ? "bad" : "default"}
              hint={`~${moneyFormat(Math.round(kpis.avgSaved))} saved per month`}
            />
            <StatTile
              label="Months within budget"
              value={kpis.budgetedMonths ? `${kpis.onTrack}/${kpis.budgetedMonths}` : "—"}
              tone={kpis.budgetedMonths && kpis.onTrack === kpis.budgetedMonths ? "good" : "default"}
              hint={kpis.budgetedMonths ? "Months that stayed under the total limit" : "No budget limits set yet"}
            />
          </div>

          {/* Money in / money out */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            <CashFlowChart rows={cashFlow} />
            <CompositionChart rows={composition} />
          </div>

          {/* Saving & discipline */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
            {savingsQ.data ? <SavingsChart stats={savingsQ.data} /> : <div className="rounded-2xl aero-in min-h-[200px]" />}
            <ComplianceChart history={history} />
          </div>

          {/* Habits */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-8">
            <CategoryHeatmap history={history} />
            <CategoryRankings history={history} />
          </div>
        </div>
      )}
    </div>
  );
}
