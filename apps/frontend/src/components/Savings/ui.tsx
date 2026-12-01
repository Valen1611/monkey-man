"use client";

import { ReactNode, useEffect } from "react";
import type { AccountKind, GoalStatus } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { localDay } from "@/src/utils/dates";

export const SAVINGS_COLOR = "#0d9488";

export const ACCOUNT_COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ea580c", "#ca8a04", "#16a34a", "#475569"];

export const today = () => localDay();

export function signedMoney(v: number) {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${moneyFormat(Math.abs(v))}`;
}

export function KindIcon({ kind, size = 28 }: { kind: AccountKind; size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static PNGs
    <img src={`/icons/savings/${kind.toLowerCase()}.png`} alt="" width={size} height={size} className="object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]" />
  );
}

/** Neumorphic modal shell with Esc-to-close. */
export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  width = "max-w-md",
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${width} max-h-[90vh] overflow-y-auto custom-scrollbar p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-5`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg text-gray-800">{title}</h2>
            {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="aero-close"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 ml-1">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-gray-500 ml-1">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full px-3.5 py-2.5 rounded-xl bg-surface aero-in-sm outline-none text-sm text-gray-800 placeholder-gray-400 focus:ring-2 focus:ring-blue-500/30 transition-shadow";

export function ChoiceRow<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
            value === o.value ? "bg-surface aero-in-sm text-blue-600" : "bg-surface aero-sm text-gray-600 hover:text-gray-800"
          }`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PrimaryButton({
  children,
  disabled,
  type = "submit",
  onClick,
  tone = "blue",
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  tone?: "blue" | "teal" | "rose";
}) {
  const bg = tone === "teal" ? "aero-primary hue-rotate-[-30deg]" : tone === "rose" ? "aero-danger" : "aero-primary";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${bg} text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-[0_6px_14px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-110 transition-all disabled:opacity-50 disabled:pointer-events-none`}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, title }: { children: ReactNode; onClick: () => void; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface aero-sm text-xs font-semibold text-gray-700 transition-all"
    >
      {children}
    </button>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="text-xs font-medium text-rose-700 px-1">{error instanceof Error ? error.message : String(error)}</p>;
}

/** Goal progress: recessed track + fill, with pacing text. */
export function GoalBar({ goal, color, compact = false }: { goal: GoalStatus; color: string; compact?: boolean }) {
  const pct = Math.min(goal.progress, 1) * 100;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold text-gray-700">{Math.floor(goal.progress * 100)}% of {moneyFormat(goal.target)}</span>
        {!compact && (
          <span className={goal.isOverdue ? "text-rose-700 font-medium" : "text-gray-500"}>
            {goal.isReached
              ? "Goal reached 🎉"
              : goal.isOverdue
                ? "Past the goal date"
                : goal.monthlyNeeded !== null
                  ? `${moneyFormat(Math.ceil(goal.monthlyNeeded))}/mo to get there`
                  : `${moneyFormat(goal.remaining)} to go`}
          </span>
        )}
      </div>
      <div className="h-2.5 rounded-full aero-in-sm p-[2px]">
        <div className="h-full rounded-full transition-[width] duration-700 aero-fill" style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
