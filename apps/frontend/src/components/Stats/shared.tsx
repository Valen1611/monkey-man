"use client";

import { ReactNode, useState } from "react";
import { moneyFormat } from "@/src/utils/utils";
import { localMonth } from "@/src/utils/dates";

// ─── Palette ──────────────────────────────────────────────────────────────────
// Validated against the #e0e0e0 surface (dataviz validator: lightness, chroma,
// CVD separation all pass). Contrast vs surface is < 3:1 for amber/teal, so every
// chart ships a legend + tooltip + table view — never color alone.
// Spending groups only — saving is tracked as its own flow (SAVED_COLOR), never as spend.
export const SERIES = {
  FIXED: { label: "Fixed", color: "#dc2626" },
  VARIABLE: { label: "Variable", color: "#ca8a04" },
} as const;

// Cash-flow trio validated together (all pairs): income / spending / saved
export const INCOME_COLOR = "#2563eb";
export const EXPENSE_COLOR = "#dc2626";
export const SAVED_COLOR = "#0d9488";
export const NET_COLOR = "#334155"; // neutral line, distinguished by shape

export const SURFACE = "#f4f8fc";
export const GRID = "#cfcfd2";
export const AXIS_TEXT = "#6b7280";

export type ExpenseGroupKey = keyof typeof SERIES;
export const EXPENSE_GROUP_KEYS: ExpenseGroupKey[] = ["FIXED", "VARIABLE"];

// ─── Formatters ───────────────────────────────────────────────────────────────
export function compactMoney(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
  return `${sign}$${Math.round(abs)}`;
}

export function monthShort(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("es-AR", { month: "short" }).replace(".", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function monthLong(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Axis tick label: month, plus 2-digit year on January / first tick. */
export function monthTick(yyyyMm: string, index: number): string {
  const [y, m] = yyyyMm.split("-");
  return index === 0 || m === "01" ? `${monthShort(yyyyMm)} '${y.slice(2)}` : monthShort(yyyyMm);
}

/** Round axis ticks (1/2/2.5/5 × 10ⁿ steps) covering [min, max], always including 0. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max, 1);
  const raw = (hi - lo) / Math.max(count - 1, 1);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= hi + step * 0.001; v += step) ticks.push(Math.round(v));
  if (ticks[ticks.length - 1] < hi) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export const currentMonthKey = () => localMonth();

export { moneyFormat };

// ─── Building blocks ──────────────────────────────────────────────────────────

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-5 min-w-0 ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base text-gray-800">{title}</h3>
          {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Legend({ items }: { items: { label: string; color: string; shape?: "dot" | "line" }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600">
          {it.shape === "line" ? (
            <span className="w-3.5 h-[2px] rounded-full" style={{ backgroundColor: it.color }} />
          ) : (
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ backgroundColor: it.color }} />
          )}
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "good" | "bad";
}) {
  const toneClass = tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-gray-800";
  return (
    <div className="p-5 rounded-2xl bg-surface aero-lg flex flex-col gap-1.5 min-w-0">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{label}</span>
      <span className={`text-[26px] leading-tight font-semibold tracking-tight ${toneClass}`}>{value}</span>
      {hint && <span className="text-xs text-gray-500">{hint}</span>}
    </div>
  );
}

/** Segmented control in the neumorphic style. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  size = "md",
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  const pad = size === "sm" ? "px-2.5 py-1 text-[11px]" : "px-4 py-1.5 text-xs";
  return (
    <div className="inline-flex p-1 gap-1 rounded-xl bg-surface aero-in-sm">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`${pad} rounded-lg font-semibold transition-all ${
            value === o.value ? "bg-surface aero-sm text-blue-600" : "text-gray-500 hover:text-gray-800"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Chart ⇄ table toggle wrapper so every value is reachable without hover. */
export function ChartOrTable({ chart, table, leading }: { chart: ReactNode; table: ReactNode; leading?: ReactNode }) {
  const [mode, setMode] = useState<"chart" | "table">("chart");
  return (
    <div className="flex flex-col gap-4 min-w-0">
      {/* One toolbar row: legend / series filter on the left, view switch on the right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">{leading}</div>
        <Segmented
          size="sm"
          value={mode}
          onChange={setMode}
          options={[
            { value: "chart", label: "Chart" },
            { value: "table", label: "Table" },
          ]}
        />
      </div>
      {mode === "chart" ? chart : <div className="overflow-x-auto custom-scrollbar">{table}</div>}
    </div>
  );
}

export function DataTable({
  columns,
  rows,
}: {
  columns: { key: string; label: string; align?: "left" | "right" }[];
  rows: Record<string, ReactNode>[];
}) {
  return (
    <table className="w-full text-xs tabular-nums">
      <thead>
        <tr className="text-gray-500">
          {columns.map((c) => (
            <th
              key={c.key}
              className={`py-2 px-2 font-semibold uppercase tracking-wider text-[10.5px] border-b border-gray-300/70 ${
                c.align === "right" ? "text-right" : "text-left"
              }`}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-gray-300/40 last:border-0">
            {columns.map((c) => (
              <td key={c.key} className={`py-2 px-2 text-gray-700 ${c.align === "right" ? "text-right" : "text-left"}`}>
                {r[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Tooltip shell used by every chart (dark glass, text tokens only). */
export function TooltipBox({ title, rows }: { title: string; rows: { label: string; color?: string; value: string; strong?: boolean }[] }) {
  return (
    <div className="rounded-xl bg-gray-900/90 backdrop-blur-md text-white shadow-xl px-3 py-2.5 text-xs min-w-[170px]">
      <div className="font-semibold text-gray-200 pb-1.5 mb-1.5 border-b border-white/10">{title}</div>
      <div className="flex flex-col gap-1">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-gray-300">
              {r.color && <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: r.color }} />}
              {r.label}
            </span>
            <span className={`tabular-nums ${r.strong ? "font-semibold text-white" : "text-gray-100"}`}>{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="h-full min-h-[160px] flex items-center justify-center rounded-2xl aero-in-sm text-sm text-gray-500 px-6 text-center">
      {children}
    </div>
  );
}
