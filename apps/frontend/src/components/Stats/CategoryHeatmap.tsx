"use client";

import { useState } from "react";
import type { BudgetHistoryMonth } from "@/src/services/statsService";
import { Card, ChartOrTable, DataTable, EmptyState, Segmented, moneyFormat, monthLong, monthTick } from "./shared";
import { aggregateCategories } from "./CategoryRankings";

// Sequential: one hue, light → dark, 5 bins (+ an empty state for zero).
const HUE = "#2563eb";
const BINS = [18, 34, 52, 72, 92];
const binColor = (i: number) => `color-mix(in oklab, ${HUE} ${BINS[i]}%, #f4f8fc)`;
const MAX_ROWS = 12;

export default function CategoryHeatmap({ history }: { history: BudgetHistoryMonth[] }) {
  const [scale, setScale] = useState<"row" | "all">("row");
  const months = history.map((m) => m.month);

  const cats = aggregateCategories(history)
    .filter((c) => c.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .slice(0, MAX_ROWS);

  const value = (catId: string, month: BudgetHistoryMonth) =>
    month.categoryBreakdown.find((c) => c.id === catId)?.actual ?? 0;

  const grid = cats.map((c) => ({ cat: c, values: history.map((m) => value(c.id, m)) }));
  const globalMax = Math.max(...grid.flatMap((g) => g.values), 1);

  const bin = (v: number, rowMax: number) => {
    if (v <= 0) return -1;
    const ref = scale === "row" ? rowMax : globalMax;
    return Math.min(BINS.length - 1, Math.floor((v / (ref || 1)) * BINS.length - 1e-9));
  };

  return (
    <Card
      title="Category Rhythm"
      subtitle={
        scale === "row"
          ? "Each category shaded against its own busiest month — spot seasonality"
          : "All categories on one scale — spot the big spenders"
      }
      action={
        <Segmented
          size="sm"
          value={scale}
          onChange={setScale}
          options={[
            { value: "row", label: "Per category" },
            { value: "all", label: "Overall" },
          ]}
        />
      }
    >
      {grid.length === 0 ? (
        <EmptyState>No categorized spending in this period yet.</EmptyState>
      ) : (
        <ChartOrTable
          chart={
            <div className="flex flex-col gap-4">
              <div className="overflow-x-auto custom-scrollbar -mx-1 px-1 pb-1">
                <div
                  className="grid gap-[3px] min-w-max"
                  style={{ gridTemplateColumns: `minmax(120px, 170px) repeat(${months.length}, minmax(30px, 1fr))` }}
                >
                  {/* Column headers */}
                  <div />
                  {months.map((m, i) => (
                    <div key={m} className="text-[10.5px] text-gray-500 text-center pb-1 whitespace-nowrap">
                      {monthTick(m, i)}
                    </div>
                  ))}

                  {grid.map(({ cat, values }) => {
                    const rowMax = Math.max(...values);
                    return (
                      <div key={cat.id} className="contents">
                        <div className="flex items-center gap-2 pr-3 min-w-0 h-8">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          <span className="text-xs font-medium text-gray-700 truncate" title={cat.name}>
                            {cat.name}
                          </span>
                        </div>
                        {values.map((v, i) => {
                          const b = bin(v, rowMax);
                          const label = `${cat.name} · ${monthLong(months[i])}: ${moneyFormat(v)}`;
                          return (
                            <div
                              key={months[i]}
                              title={label}
                              aria-label={label}
                              className={`h-8 rounded-md transition-transform hover:scale-110 hover:z-10 ${b < 0 ? "aero-in-sm" : ""}`}
                              style={b >= 0 ? { backgroundColor: binColor(b) } : undefined}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scale legend */}
              <div className="flex items-center gap-2 text-[11px] text-gray-500">
                <span>None</span>
                <span className="w-5 h-3 rounded-[3px] aero-in-sm" />
                <span className="ml-2">Low</span>
                {BINS.map((_, i) => (
                  <span key={i} className="w-5 h-3 rounded-[3px]" style={{ backgroundColor: binColor(i) }} />
                ))}
                <span>High</span>
                <span className="ml-auto hidden sm:inline">Hover a cell for the amount</span>
              </div>
            </div>
          }
          table={
            <DataTable
              columns={[
                { key: "cat", label: "Category" },
                ...months.map((m, i) => ({ key: m, label: monthTick(m, i), align: "right" as const })),
                { key: "total", label: "Total", align: "right" },
              ]}
              rows={grid.map(({ cat, values }) => ({
                cat: cat.name,
                ...Object.fromEntries(values.map((v, i) => [months[i], v ? moneyFormat(v) : "—"])),
                total: <strong className="font-semibold text-gray-800">{moneyFormat(cat.actual)}</strong>,
              }))}
            />
          }
        />
      )}
    </Card>
  );
}
