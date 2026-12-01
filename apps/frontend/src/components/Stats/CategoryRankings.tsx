"use client";

import { useState } from "react";
import type { BudgetHistoryMonth } from "@/src/services/statsService";
import { Card, EmptyState, Segmented, moneyFormat } from "./shared";

const EXPENSE_GROUPS = new Set(["FIXED", "VARIABLE"]); // saving isn't spending
const BAR_COLOR = "#475569"; // single series → single color; identity comes from the dot
const OVER_COLOR = "#dc2626";
const TOP_N = 7;

interface CategoryAgg {
  id: string;
  name: string;
  color: string;
  group: string;
  actual: number;
  overspend: number;
  monthsOver: number;
  monthsBudgeted: number;
}

export function aggregateCategories(history: BudgetHistoryMonth[]): CategoryAgg[] {
  const map = new Map<string, CategoryAgg>();
  for (const m of history) {
    for (const c of m.categoryBreakdown) {
      if (!EXPENSE_GROUPS.has(c.group)) continue;
      const a =
        map.get(c.id) ??
        { id: c.id, name: c.name, color: c.color, group: c.group, actual: 0, overspend: 0, monthsOver: 0, monthsBudgeted: 0 };
      a.actual += c.actual;
      if (c.limit > 0) a.monthsBudgeted += 1;
      if (c.isOver) {
        a.monthsOver += 1;
        a.overspend += c.diff;
      }
      map.set(c.id, a);
    }
  }
  return [...map.values()];
}

/** Ranked horizontal bars: where the money goes, or where limits break. */
export default function CategoryRankings({ history }: { history: BudgetHistoryMonth[] }) {
  const [mode, setMode] = useState<"spend" | "over">("spend");
  const all = aggregateCategories(history);

  const total = all.reduce((a, c) => a + c.actual, 0);
  const ranked =
    mode === "spend"
      ? all.filter((c) => c.actual > 0).sort((a, b) => b.actual - a.actual)
      : all.filter((c) => c.overspend > 0).sort((a, b) => b.overspend - a.overspend);

  const top = ranked.slice(0, TOP_N);
  const rest = ranked.slice(TOP_N);
  const restValue = rest.reduce((a, c) => a + (mode === "spend" ? c.actual : c.overspend), 0);
  const max = Math.max(...top.map((c) => (mode === "spend" ? c.actual : c.overspend)), restValue, 1);

  return (
    <Card
      title="Categories"
      subtitle={mode === "spend" ? "Total spend per category over the period" : "Amount spent above the limit, summed"}
      action={
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: "spend", label: "Top spend" },
            { value: "over", label: "Overspent" },
          ]}
        />
      }
    >
      {top.length === 0 ? (
        <EmptyState>{mode === "spend" ? "No categorized spending yet." : "No category went over its limit. 🎉"}</EmptyState>
      ) : (
        <ol className="flex flex-col gap-3.5">
          {top.map((c) => {
            const value = mode === "spend" ? c.actual : c.overspend;
            return (
              <li key={c.id} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="font-medium text-gray-800 truncate">{c.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-gray-800 font-semibold">
                    {moneyFormat(value)}
                    <span className="ml-1.5 text-[11px] font-medium text-gray-500">
                      {mode === "spend"
                        ? `${Math.round((value / (total || 1)) * 100)}%`
                        : `${c.monthsOver}/${c.monthsBudgeted} mo`}
                    </span>
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full aero-in-sm p-[2px]">
                  <div
                    className="h-full rounded-full transition-[width] duration-500 aero-fill"
                    style={{ width: `${Math.max((value / max) * 100, 2)}%`, backgroundColor: mode === "spend" ? BAR_COLOR : OVER_COLOR }}
                  />
                </div>
              </li>
            );
          })}
          {rest.length > 0 && (
            <li className="flex items-baseline justify-between text-xs text-gray-500 pt-1 border-t border-gray-300/60">
              <span>
                + {rest.length} other {rest.length === 1 ? "category" : "categories"}
              </span>
              <span className="tabular-nums">{moneyFormat(restValue)}</span>
            </li>
          )}
        </ol>
      )}
    </Card>
  );
}
