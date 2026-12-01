"use client";

import Link from "next/link";
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SavingsStats } from "@/src/services/savingsService";
import {
  AXIS_TEXT,
  Card,
  ChartOrTable,
  DataTable,
  EmptyState,
  GRID,
  Legend,
  SAVED_COLOR,
  TooltipBox,
  compactMoney,
  moneyFormat,
  monthLong,
  monthTick,
  niceTicks,
} from "./shared";

const TARGET_COLOR = "#475569";

/** Saving as one abstract number per month: how much went into savings, vs. the savings budget target. */
export default function SavingsChart({ stats }: { stats: SavingsStats }) {
  // Months without a target stay out of the target line (null breaks it) instead of dropping to 0
  const rows = stats.months.map((r) => ({ ...r, targetLine: r.target > 0 ? r.target : null }));
  const hasTarget = rows.some((r) => r.target > 0);
  const hasData = rows.some((r) => r.saved !== 0 || r.target > 0);
  const ticks = Object.fromEntries(rows.map((r, i) => [r.month, monthTick(r.month, i)]));
  const yTicks = niceTicks(Math.min(0, ...rows.map((r) => r.saved)), Math.max(0, ...rows.map((r) => Math.max(r.saved, r.target))));
  const monthsHitTarget = rows.filter((r) => r.target > 0 && r.saved >= r.target).length;
  const monthsWithTarget = rows.filter((r) => r.target > 0).length;

  return (
    <Card
      title="Saving"
      subtitle="Money moved into savings each month, across all savings accounts"
      action={
        <Link href="/savings" className="text-xs font-semibold text-blue-600 hover:underline">
          Accounts & goals →
        </Link>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Saved in period", value: moneyFormat(stats.periodSaved) },
          { label: "Savings rate", value: stats.savingsRate === null ? "—" : `${Math.round(stats.savingsRate * 100)}%`, hint: "of income" },
          {
            label: hasTarget ? "Target hit" : "Savings value",
            value: hasTarget ? `${monthsHitTarget}/${monthsWithTarget} mo` : moneyFormat(stats.portfolioValue),
          },
        ].map((s) => (
          <div key={s.label} className="px-4 py-3 rounded-2xl aero-in-sm min-w-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-gray-500 truncate">{s.label}</div>
            <div className="text-base font-semibold mt-0.5 truncate text-gray-800">
              {s.value}
              {s.hint && <span className="ml-1 text-[11px] font-medium text-gray-500">{s.hint}</span>}
            </div>
          </div>
        ))}
      </div>

      {!hasData ? (
        <EmptyState>Nothing saved in this period yet. Log a savings transaction or save into an account.</EmptyState>
      ) : (
        <ChartOrTable
          leading={
            <Legend
              items={[
                { label: "Saved", color: SAVED_COLOR },
                ...(hasTarget ? [{ label: "Monthly target (savings budget)", color: TARGET_COLOR, shape: "line" as const }] : []),
              ]}
            />
          }
          chart={
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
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
                    domain={[yTicks[0], yTicks[yTicks.length - 1]]}
                    ticks={yTicks}
                    tickFormatter={compactMoney}
                    tick={{ fill: AXIS_TEXT, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={56}
                  />
                  <ReferenceLine y={0} stroke="#b9bbc0" />
                  <Tooltip
                    cursor={{ fill: "rgba(0,0,0,0.04)" }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const r = payload[0].payload as SavingsStats["months"][number];
                      return (
                        <TooltipBox
                          title={monthLong(String(label))}
                          rows={[
                            { label: "Saved (net)", color: SAVED_COLOR, value: moneyFormat(r.saved), strong: true },
                            { label: "Deposited", value: moneyFormat(r.deposits) },
                            { label: "Withdrawn", value: moneyFormat(r.withdrawals) },
                            ...(r.target ? [{ label: "Target", color: TARGET_COLOR, value: moneyFormat(r.target) }] : []),
                            ...(r.income ? [{ label: "Rate", value: `${Math.round((r.saved / r.income) * 100)}% of income` }] : []),
                          ]}
                        />
                      );
                    }}
                  />
                  <Bar dataKey="saved" fill={SAVED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={26} />
                  {hasTarget && (
                    <Line
                      dataKey="targetLine"
                      type="linear"
                      stroke={TARGET_COLOR}
                      strokeWidth={2}
                      connectNulls={false}
                      dot={{ r: 4, fill: TARGET_COLOR, stroke: "#f4f8fc", strokeWidth: 2 }}
                      activeDot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          }
          table={
            <DataTable
              columns={[
                { key: "month", label: "Month" },
                { key: "deposits", label: "Deposited", align: "right" },
                { key: "withdrawals", label: "Withdrawn", align: "right" },
                { key: "saved", label: "Saved (net)", align: "right" },
                { key: "target", label: "Target", align: "right" },
              ]}
              rows={rows.map((r) => ({
                month: monthLong(r.month),
                deposits: moneyFormat(r.deposits),
                withdrawals: moneyFormat(r.withdrawals),
                saved: <strong className="font-semibold text-gray-800">{moneyFormat(r.saved)}</strong>,
                target: r.target ? moneyFormat(r.target) : "—",
              }))}
            />
          }
        />
      )}
    </Card>
  );
}
