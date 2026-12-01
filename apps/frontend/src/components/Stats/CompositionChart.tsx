"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AXIS_TEXT,
  Card,
  ChartOrTable,
  DataTable,
  EXPENSE_GROUP_KEYS,
  EmptyState,
  ExpenseGroupKey,
  GRID,
  SERIES,
  SURFACE,
  TooltipBox,
  compactMoney,
  moneyFormat,
  monthLong,
  monthTick,
  niceTicks,
} from "./shared";

export interface CompositionRow {
  month: string;
  FIXED: number;
  VARIABLE: number;
}

/**
 * Stacked monthly spending by group. Groups can be toggled; colors follow the
 * group (never re-assigned when one is hidden).
 */
export default function CompositionChart({ rows }: { rows: CompositionRow[] }) {
  const [visible, setVisible] = useState<ExpenseGroupKey[]>(EXPENSE_GROUP_KEYS);
  const toggle = (k: ExpenseGroupKey) =>
    setVisible((prev) => (prev.includes(k) ? (prev.length === 1 ? prev : prev.filter((x) => x !== k)) : [...prev, k]));

  // Keep stack order fixed; the top-most visible segment gets the rounded cap.
  const order = EXPENSE_GROUP_KEYS.filter((k) => visible.includes(k));
  const totals = rows.map((r) => order.reduce((a, k) => a + r[k], 0));
  // Average over months with any spend, matching the KPI tiles
  const activeTotals = totals.filter((t) => t > 0);
  const avg = activeTotals.length ? activeTotals.reduce((a, b) => a + b, 0) / activeTotals.length : 0;
  const yTicks = niceTicks(0, Math.max(...totals, 0));
  const hasData = totals.some((t) => t > 0);
  const ticks = Object.fromEntries(rows.map((r, i) => [r.month, monthTick(r.month, i)]));

  // Legend doubles as the series filter
  const seriesFilter = (
      <div className="flex flex-wrap items-center gap-2">
        {EXPENSE_GROUP_KEYS.map((k) => {
          const on = visible.includes(k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              aria-pressed={on}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                on ? "bg-surface aero-sm text-gray-700" : "text-gray-400 aero-in-sm"
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: on ? SERIES[k].color : "#b5b7bb" }} />
              {SERIES[k].label}
            </button>
          );
        })}
      </div>
  );

  return (
    <Card
      title="Spending Trend"
      subtitle="Monthly spending by group (savings excluded)"
      action={
        <div className="text-right">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Monthly average</div>
          <div className="text-lg font-semibold text-gray-800">{moneyFormat(Math.round(avg))}</div>
        </div>
      }
    >
      {!hasData ? (
        <EmptyState>No spending recorded in this period yet.</EmptyState>
      ) : (
        <ChartOrTable
          leading={seriesFilter}
          chart={
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(m: string) => ticks[m]}
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: GRID }}
                    interval="preserveStartEnd"
                    minTickGap={8}
                  />
                  <YAxis domain={[0, yTicks[yTicks.length - 1]]} ticks={yTicks} tickFormatter={compactMoney} tick={{ fill: AXIS_TEXT, fontSize: 11 }} tickLine={false} axisLine={false} width={56} />
                  <Tooltip
                    cursor={{ fill: "rgba(0,0,0,0.04)" }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const r = payload[0].payload as CompositionRow;
                      const total = order.reduce((a, k) => a + r[k], 0);
                      return (
                        <TooltipBox
                          title={monthLong(String(label))}
                          rows={[
                            ...[...order].reverse().map((k) => ({ label: SERIES[k].label, color: SERIES[k].color, value: moneyFormat(r[k]) })),
                            { label: "Total", value: moneyFormat(total), strong: true },
                          ]}
                        />
                      );
                    }}
                  />
                  {order.map((k, i) => (
                    <Bar
                      key={k}
                      dataKey={k}
                      stackId="spend"
                      fill={SERIES[k].color}
                      stroke={SURFACE}
                      strokeWidth={2}
                      maxBarSize={28}
                      radius={i === order.length - 1 ? [4, 4, 0, 0] : 0}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          }
          table={
            <DataTable
              columns={[
                { key: "month", label: "Month" },
                ...order.map((k) => ({ key: k, label: SERIES[k].label, align: "right" as const })),
                { key: "total", label: "Total", align: "right" },
              ]}
              rows={rows.map((r, i) => ({
                month: monthLong(r.month),
                ...Object.fromEntries(order.map((k) => [k, moneyFormat(r[k])])),
                total: <strong className="font-semibold text-gray-800">{moneyFormat(totals[i])}</strong>,
              }))}
            />
          }
        />
      )}
    </Card>
  );
}
