"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  AXIS_TEXT,
  Card,
  ChartOrTable,
  DataTable,
  EXPENSE_COLOR,
  EmptyState,
  GRID,
  INCOME_COLOR,
  Legend,
  NET_COLOR,
  SAVED_COLOR,
  SURFACE,
  TooltipBox,
  compactMoney,
  moneyFormat,
  monthLong,
  monthTick,
  niceTicks,
} from "./shared";

export interface CashFlowRow {
  month: string;
  income: number;
  expenses: number; // spending only (fixed + variable)
  saved: number; // net moved into savings
  net: number; // income − spending − saved: what's left unassigned
}

export default function CashFlowChart({ rows }: { rows: CashFlowRow[] }) {
  const totalNet = rows.reduce((a, r) => a + r.net, 0);
  const hasData = rows.some((r) => r.income || r.expenses);
  const ticks = Object.fromEntries(rows.map((r, i) => [r.month, monthTick(r.month, i)]));
  const yTicks = niceTicks(
    Math.min(...rows.map((r) => Math.min(r.net, 0))),
    Math.max(...rows.map((r) => Math.max(r.income, r.expenses, r.saved, r.net)))
  );
  const legend = (
    <Legend
      items={[
        { label: "Income", color: INCOME_COLOR },
        { label: "Spent", color: EXPENSE_COLOR },
        { label: "Saved", color: SAVED_COLOR },
        { label: "Left over", color: NET_COLOR, shape: "line" },
      ]}
    />
  );

  return (
    <Card
      title="Cash Flow"
      subtitle="Where each month's income went: spent, saved, or left over"
      action={
        <div className="text-right">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Left over in period</div>
          <div className={`text-lg font-semibold ${totalNet >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
            {totalNet >= 0 ? "+" : ""}
            {moneyFormat(totalNet)}
          </div>
        </div>
      }
    >
      {!hasData ? (
        <EmptyState>No income or expenses recorded in this period yet.</EmptyState>
      ) : (
        <ChartOrTable
          leading={legend}
          chart={
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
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
                      const r = payload[0].payload as CashFlowRow;
                      return (
                        <TooltipBox
                          title={monthLong(String(label))}
                          rows={[
                            { label: "Income", color: INCOME_COLOR, value: moneyFormat(r.income) },
                            { label: "Spent", color: EXPENSE_COLOR, value: moneyFormat(r.expenses) },
                            { label: "Saved", color: SAVED_COLOR, value: moneyFormat(r.saved) },
                            { label: "Left over", color: NET_COLOR, value: `${r.net >= 0 ? "+" : ""}${moneyFormat(r.net)}`, strong: true },
                          ]}
                        />
                      );
                    }}
                  />
                  <Bar dataKey="income" name="Income" fill={INCOME_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="expenses" name="Spent" fill={EXPENSE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="saved" name="Saved" fill={SAVED_COLOR} radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Line
                    dataKey="net"
                    name="Left over"
                    type="monotone"
                    stroke={NET_COLOR}
                    strokeWidth={2}
                    dot={{ r: 4, fill: NET_COLOR, stroke: SURFACE, strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: NET_COLOR, stroke: SURFACE, strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          }
          table={
            <DataTable
              columns={[
                { key: "month", label: "Month" },
                { key: "income", label: "Income", align: "right" },
                { key: "expenses", label: "Spent", align: "right" },
                { key: "saved", label: "Saved", align: "right" },
                { key: "net", label: "Left over", align: "right" },
              ]}
              rows={rows.map((r) => ({
                month: monthLong(r.month),
                income: moneyFormat(r.income),
                expenses: moneyFormat(r.expenses),
                saved: moneyFormat(r.saved),
                net: (
                  <span className={r.net >= 0 ? "text-emerald-700" : "text-rose-700"}>
                    {r.net >= 0 ? "+" : ""}
                    {moneyFormat(r.net)}
                  </span>
                ),
              }))}
            />
          }
        />
      )}
    </Card>
  );
}
