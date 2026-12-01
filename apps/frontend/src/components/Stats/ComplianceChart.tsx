"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { BudgetHistoryMonth } from "@/src/services/statsService";
import {
  AXIS_TEXT,
  Card,
  ChartOrTable,
  DataTable,
  EmptyState,
  GRID,
  Segmented,
  TooltipBox,
  moneyFormat,
  monthLong,
  monthTick,
} from "./shared";

// Status colors are reserved for state and always paired with an icon + label.
const STATUS = {
  under: { label: "On track", color: "#059669", icon: "✓" },
  warning: { label: "Close (≥90%)", color: "#ca8a04", icon: "!" },
  over: { label: "Over budget", color: "#dc2626", icon: "▲" },
  unbudgeted: { label: "No limits", color: "#a1a1aa", icon: "–" },
} as const;
type Status = keyof typeof STATUS;

type GroupFilter = "ALL" | "FIXED" | "VARIABLE";

interface Row {
  month: string;
  limit: number;
  actual: number;
  pct: number; // actual / limit × 100 (uncapped)
  shown: number; // capped for drawing
  status: Status;
}

const CAP = 150;

function toRows(history: BudgetHistoryMonth[], group: GroupFilter): Row[] {
  return history.map((m) => {
    const { limit, actual } =
      group === "ALL"
        ? { limit: m.totalExpenseLimit, actual: m.totalExpenseActual }
        : m.byGroup[group] ?? { limit: 0, actual: 0 };
    const pct = limit > 0 ? (actual / limit) * 100 : 0;
    const status: Status = limit === 0 ? "unbudgeted" : actual > limit ? "over" : actual >= limit * 0.9 ? "warning" : "under";
    return { month: m.month, limit, actual, pct, shown: limit > 0 ? Math.min(pct, CAP) : 4, status }; // 4% gray stub marks "no limits"
  });
}

export default function ComplianceChart({ history }: { history: BudgetHistoryMonth[] }) {
  const [group, setGroup] = useState<GroupFilter>("ALL");
  const rows = toRows(history, group);
  const budgeted = rows.filter((r) => r.limit > 0);
  const onTrack = budgeted.filter((r) => r.status !== "over").length;
  const avgPct = budgeted.length ? Math.round(budgeted.reduce((a, r) => a + r.pct, 0) / budgeted.length) : 0;
  const surplus = budgeted.reduce((a, r) => a + (r.limit - r.actual), 0);
  const ticks = Object.fromEntries(rows.map((r, i) => [r.month, monthTick(r.month, i)]));
  const presentStatuses = (Object.keys(STATUS) as Status[]).filter((s) => rows.some((r) => r.status === s));

  // Status legend — icon + label, never color alone
  const statusLegend = (
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {presentStatuses.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600">
                    <span
                      className="w-4 h-4 rounded-[5px] text-[9px] font-bold text-white flex items-center justify-center"
                      style={{ backgroundColor: STATUS[s].color }}
                    >
                      {STATUS[s].icon}
                    </span>
                    {STATUS[s].label}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600">
                  <span className="w-3.5 h-[1.5px] bg-gray-600" />
                  Limit (100%)
                </span>
                {rows.some((r) => r.pct > CAP) && <span className="text-xs text-gray-500">Bars cap at {CAP}%</span>}
              </div>
  );

  return (
    <Card
      title="Budget Compliance"
      subtitle="Spending as a share of each month's limit (100% is the line). Savings targets are on the Savings chart."
      action={
        <Segmented
          size="sm"
          value={group}
          onChange={setGroup}
          options={[
            { value: "ALL", label: "All" },
            { value: "FIXED", label: "Fixed" },
            { value: "VARIABLE", label: "Variable" },
          ]}
        />
      }
    >
      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Avg. of limit", value: budgeted.length ? `${avgPct}%` : "—", tone: avgPct > 100 ? "text-rose-700" : "text-gray-800" },
          { label: "Months on track", value: budgeted.length ? `${onTrack}/${budgeted.length}` : "—", tone: "text-gray-800" },
          {
            label: "Unspent allowance",
            value: budgeted.length ? `${surplus >= 0 ? "+" : ""}${moneyFormat(surplus)}` : "—",
            tone: surplus >= 0 ? "text-emerald-700" : "text-rose-700",
          },
        ].map((s) => (
          <div key={s.label} className="px-4 py-3 rounded-2xl aero-in-sm min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-gray-500 truncate">{s.label}</div>
            <div className={`text-base font-semibold mt-0.5 truncate ${s.tone}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {budgeted.length === 0 ? (
        <EmptyState>No budget limits were set for this group in the selected period.</EmptyState>
      ) : (
        <ChartOrTable
          leading={statusLegend}
          chart={
            <div className="flex flex-col gap-3">
              <div className="h-[240px] w-full">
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
                    <YAxis
                      domain={[0, CAP]}
                      ticks={[0, 50, 100, 150]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <ReferenceLine y={100} stroke="#4b5563" strokeWidth={1.5} />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.04)" }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        const r = payload[0].payload as Row;
                        const s = STATUS[r.status];
                        return (
                          <TooltipBox
                            title={monthLong(String(label))}
                            rows={[
                              { label: `${s.icon} ${s.label}`, color: s.color, value: r.limit ? `${Math.round(r.pct)}%` : "—", strong: true },
                              { label: "Spent", value: moneyFormat(r.actual) },
                              { label: "Limit", value: moneyFormat(r.limit) },
                              { label: r.limit - r.actual >= 0 ? "Left" : "Over by", value: moneyFormat(Math.abs(r.limit - r.actual)) },
                            ]}
                          />
                        );
                      }}
                    />
                    <Bar dataKey="shown" radius={[4, 4, 0, 0]} maxBarSize={26}>
                      {rows.map((r) => (
                        <Cell key={r.month} fill={STATUS[r.status].color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          }
          table={
            <DataTable
              columns={[
                { key: "month", label: "Month" },
                { key: "status", label: "Status" },
                { key: "actual", label: "Spent", align: "right" },
                { key: "limit", label: "Limit", align: "right" },
                { key: "pct", label: "% of limit", align: "right" },
              ]}
              rows={rows.map((r) => ({
                month: monthLong(r.month),
                status: `${STATUS[r.status].icon} ${STATUS[r.status].label}`,
                actual: moneyFormat(r.actual),
                limit: moneyFormat(r.limit),
                pct: r.limit ? `${Math.round(r.pct)}%` : "—",
              }))}
            />
          }
        />
      )}
    </Card>
  );
}
