"use client";

import { useMemo, useState, useRef, useEffect, useCallback } from "react";
import { moneyFormat } from "@/src/utils/utils";
import { Transaction } from "@/src/services/transactionService";
import { Category } from "@/src/hooks/useCategories";
import { useDeleteTransaction } from "@/src/hooks/useTransactions";
import { isDayOnly, parseDate } from "@/src/utils/dates";

const CATEGORY_GROUP_ORDER = ['VARIABLE', 'FIXED', 'TRANSFER', 'SAVINGS', 'INCOME'];

export interface TransactionCardProps {
  transaction: Transaction;
  onEdit?: (transaction: Transaction) => void;
  onDelete?: (id: string) => void;
  categories?: Category[];
  onAssignCategory?: (transactionId: string, categoryId: string) => void;
  isUpdatingCategory?: boolean;
  variant?: "raised" | "inset";
  className?: string;
}

// ─── Category Combobox ────────────────────────────────────────────────────────

interface CategoryComboboxProps {
  categories: Category[];
  groups: string[];
  onSelect: (categoryId: string) => void;
  disabled?: boolean;
}

function CategoryCombobox({ categories, groups, onSelect, disabled }: CategoryComboboxProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Filter categories by query
  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .map((grp) => ({
        grp,
        items: categories.filter(
          (c) => c.group === grp && (q === "" || c.name.toLowerCase().includes(q))
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [categories, groups, query]);

  // Flat list of visible items for keyboard nav
  const flatItems = useMemo(
    () => filteredGroups.flatMap((g) => g.items),
    [filteredGroups]
  );

  // Reset highlight when filter changes
  useEffect(() => {
    setHighlighted(flatItems[0]?.id ?? null);
  }, [query]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  // Inside a scrolling list, bring the whole dropdown into view when it opens
  useEffect(() => {
    if (isOpen) dropdownRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (!highlighted || !dropdownRef.current) return;
    const el = dropdownRef.current.querySelector(`[data-id="${highlighted}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [highlighted]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter") setIsOpen(true);
        return;
      }
      if (e.key === "Escape") {
        setIsOpen(false);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = flatItems.findIndex((c) => c.id === highlighted);
        const next =
          e.key === "ArrowDown"
            ? flatItems[(idx + 1) % flatItems.length]
            : flatItems[(idx - 1 + flatItems.length) % flatItems.length];
        setHighlighted(next?.id ?? null);
        return;
      }
      if (e.key === "Enter" && highlighted) {
        onSelect(highlighted);
        setIsOpen(false);
        setQuery("");
      }
    },
    [isOpen, flatItems, highlighted, onSelect]
  );

  const handleSelect = (id: string) => {
    onSelect(id);
    setIsOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Input */}
      <div
        className={`flex items-center gap-2 w-full py-1.5 px-2.5 rounded-lg bg-surface transition-all ${
          isOpen
            ? "aero-in-sm ring-1 ring-amber-400/60"
            : "aero-in-sm"
        }`}
      >
        <span className="text-gray-400 text-xs shrink-0">⚡</span>
        <input
          ref={inputRef}
          type="text"
          value={query}
          disabled={disabled}
          placeholder={disabled ? "Assigning category..." : "Search category..."}
          className="flex-1 bg-transparent outline-none text-xs font-bold text-gray-700 placeholder-gray-400 disabled:opacity-50 min-w-0"
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            setIsOpen((v) => !v);
            if (!isOpen) inputRef.current?.focus();
          }}
          className="shrink-0 text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
          aria-label="Toggle category list"
        >
          <svg
            className={`w-3 h-3 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
            viewBox="0 0 12 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="2,4 6,8 10,4" />
          </svg>
        </button>
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div
          ref={dropdownRef}
          className="absolute z-50 left-0 right-0 mt-1.5 scroll-mb-24 aero-menu max-h-56 overflow-y-auto custom-scrollbar"
        >
          {filteredGroups.length === 0 ? (
            <div className="px-3 py-3 text-xs font-bold text-gray-400 text-center">
              No categories found
            </div>
          ) : (
            filteredGroups.map(({ grp, items }) => (
              <div key={grp}>
                {/* Group label */}
                <div className="px-3 pt-2.5 pb-1 text-[10px] font-black uppercase tracking-widest text-gray-400 select-none">
                  {grp}
                </div>
                {items.map((c) => (
                  <button
                    key={c.id}
                    data-id={c.id}
                    type="button"
                    onMouseDown={(e) => {
                      // prevent input blur before click fires
                      e.preventDefault();
                      handleSelect(c.id);
                    }}
                    onMouseEnter={() => setHighlighted(c.id)}
                    className={`w-full text-left px-3 py-1.5 text-xs font-bold flex items-center gap-2 transition-all rounded-lg mx-auto ${
                      highlighted === c.id
                        ? "bg-surface-lo aero-in-sm"
                        : "hover:bg-sky-100"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: c.color ?? "#9ca3af" }}
                    />
                    <span style={{ color: c.color ?? "#374151" }}>{c.name}</span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Small visual helpers ─────────────────────────────────────────────────────

/** Hex color → same color with alpha (falls back to neutral gray). */
function tint(color: string | undefined | null, alpha: number): string {
  const hex = color && /^#([0-9a-f]{6})$/i.test(color) ? color : "#6b7280";
  const a = Math.round(alpha * 255).toString(16).padStart(2, "0");
  return `${hex}${a}`;
}

function TransferIcon() {
  return (
    <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h11l-3-3" />
      <path d="M16 13H5l3 3" />
    </svg>
  );
}

function IncomeIcon() {
  return (
    <svg viewBox="0 0 20 20" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 6 6 14" />
      <path d="M6 7.5V14h6.5" />
    </svg>
  );
}

function BoltIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      <path d="M9.2 1.2 3.4 9h4l-.9 5.8L12.6 7h-4l.6-5.8Z" />
    </svg>
  );
}

function PencilIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 2.5 13.5 5 6 12.5 3 13l.5-3L11 2.5Z" />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg viewBox="0 0 16 16" className="w-3 h-3 text-gray-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 8h10M9.5 4.5 13 8l-3.5 3.5" />
    </svg>
  );
}

function WalletTag({ wallet }: { wallet: { name: string; color: string } }) {
  return (
    <span className="inline-flex items-center gap-1 min-w-0 shrink">
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: wallet.color, boxShadow: `0 0 0 2px ${tint(wallet.color, 0.18)}` }}
      />
      <span className="truncate font-semibold text-gray-600">{wallet.name}</span>
    </span>
  );
}

// ─── Type icons (Microsoft Fluent Emoji 3D, MIT — see /public/icons/txn/LICENSE) ──
// If a file is ever missing, the SVG fallback shows instead.

type TxKind = "transfer" | "savings" | "income" | "expense" | "uncategorized";

const TX_ICON_FILE: Record<TxKind, string> = {
  transfer: "/icons/txn/transfer.png", // Fluent "Left-right arrow"
  savings: "/icons/txn/savings.png", // Fluent "Bank"
  income: "/icons/txn/income.png", // Fluent "Money bag"
  expense: "/icons/txn/expense.png", // Fluent "Money with wings"
  uncategorized: "/icons/txn/uncategorized.png", // Fluent "Red question mark"
};

function TxKindIcon({ kind, fallback }: { kind: TxKind; fallback: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static PNGs, no optimization needed
    <img
      src={TX_ICON_FILE[kind]}
      alt=""
      width={28}
      height={28}
      className="w-7 h-7 object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]"
      onError={() => setFailed(true)}
    />
  );
}

// ─── TransactionCard ──────────────────────────────────────────────────────────

export default function TransactionCard({
  transaction,
  onEdit,
  onDelete,
  categories,
  onAssignCategory,
  isUpdatingCategory = false,
  variant = "raised",
  className = "",
}: TransactionCardProps) {
  const deleteMutation = useDeleteTransaction();

  const group = transaction.category?.group;
  const isTransfer = group === "TRANSFER" || Boolean(transaction.toWalletId);
  // An uncategorized transaction keeps the direction it had
  const isIncome = group === "INCOME" || (!transaction.category && Boolean(transaction.creditsWallet));
  const isSavings = group === "SAVINGS";
  const isExpense =
    !isTransfer &&
    !isIncome &&
    (group === "FIXED" || group === "VARIABLE" || isSavings || !transaction.category);
  const isUncategorized = !transaction.categoryId || !transaction.category;

  const dateStr = useMemo(() => {
    if (!transaction.date) return "";
    const d = parseDate(transaction.date);
    if (isNaN(d.getTime())) return transaction.date;
    const dayOnly = isDayOnly(transaction.date);
    const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return dayOnly ? "Today" : `Today ${time}`;
    const day = d.toLocaleDateString([], { month: "short", day: "numeric" });
    return dayOnly ? day : `${day} ${time}`;
  }, [transaction.date]);

  const groups = useMemo(() => {
    if (!categories) return [];
    return Array.from(new Set(categories.map((c) => c.group))).sort((a, b) => {
      const idxA = CATEGORY_GROUP_ORDER.indexOf(a);
      const idxB = CATEGORY_GROUP_ORDER.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
  }, [categories]);

  const handleDelete = () => {
    if (onDelete) {
      onDelete(transaction.id);
    } else {
      deleteMutation.mutate(transaction.id);
    }
  };

  const title = transaction.description || transaction.category?.name || (isTransfer ? "Transfer" : "Transaction");

  // Avatar: transfer / income get an icon; everything else the category initial
  const accent = isTransfer
    ? isSavings
      ? "#0d9488"
      : "#2563eb"
    : isIncome
      ? "#059669"
      : isUncategorized
        ? "#d97706"
        : transaction.category?.color || "#6b7280";

  const kind: TxKind = isTransfer
    ? isSavings
      ? "savings"
      : "transfer"
    : isSavings
      ? "savings"
      : isIncome
        ? "income"
        : isUncategorized
          ? "uncategorized"
          : "expense";

  const fallbackGlyph = isTransfer ? (
    <TransferIcon />
  ) : isIncome ? (
    <IncomeIcon />
  ) : isUncategorized ? (
    <span className="text-sm font-bold">?</span>
  ) : (
    <span className="text-sm font-bold uppercase">{transaction.category?.name.slice(0, 1)}</span>
  );

  // Savings is its own flow (not spending): teal, and signed from the wallet's point of view —
  // a deposit leaves the wallet (−), a withdrawal comes back (+).
  const isSavingsFlow = isSavings && !transaction.toWalletId;
  const isSavingsWithdrawal = isSavingsFlow && transaction.amount < 0;
  const amountClass = isSavings
    ? "text-teal-700"
    : isTransfer
      ? "text-slate-700"
      : isIncome
        ? "text-emerald-600"
        : isExpense
          ? "text-rose-600"
          : "text-gray-700";
  const sign = isSavingsFlow
    ? isSavingsWithdrawal
      ? "+"
      : "−"
    : isTransfer
      ? ""
      : isIncome
        ? "+"
        : isExpense
          ? "−"
          : "";
  const savingsTarget = transaction.savingsAccount ?? { name: "Unassigned savings", color: "#94a3b8" };

  const shadowClass = variant === "inset" ? "aero-in" : "aero";
  const hasActions = Boolean(onEdit || onDelete);

  return (
    <div
      className={`relative p-3 pl-3.5 rounded-2xl bg-surface ${shadowClass} transition-shadow group flex flex-col gap-2.5 ${className}`}
    >
      {/* Pending accent bar */}
      {isUncategorized && (
        <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-amber-400" aria-hidden />
      )}

      <div className="flex items-center gap-3">
        {/* Avatar */}
        <div
          className="relative w-10 h-10 rounded-xl shrink-0 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
          style={{ backgroundColor: tint(accent, 0.14), color: accent }}
        >
          <TxKindIcon key={kind} kind={kind} fallback={fallbackGlyph} />
          {/* Origin marker: auto-ingested vs manual */}
          <span
            title={transaction.isAutomatic ? "Automatically ingested from email/sync" : "Manually entered"}
            className={`absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full bg-surface aero-sm flex items-center justify-center ${
              transaction.isAutomatic ? "text-indigo-500" : "text-gray-400"
            }`}
          >
            {transaction.isAutomatic ? <BoltIcon className="w-2.5 h-2.5" /> : <PencilIcon className="w-2.5 h-2.5" />}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          {/* Line 1: title + amount */}
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-semibold text-[13.5px] text-gray-800 truncate" title={title}>
              {title}
            </span>
            <span className={`font-bold text-[13.5px] tabular-nums shrink-0 ${amountClass}`}>
              {sign}
              {moneyFormat(Math.abs(transaction.amount))}
            </span>
          </div>

          {/* Line 2: context (wallet flow / category) + date or actions */}
          <div className="flex items-center justify-between gap-2 mt-1 text-[11.5px]">
            <div className="flex items-center gap-1.5 min-w-0 text-gray-500">
              {isSavingsFlow ? (
                // wallet → savings account (or back)
                isSavingsWithdrawal ? (
                  <>
                    <WalletTag wallet={savingsTarget} />
                    <ArrowRight />
                    {transaction.wallet && <WalletTag wallet={transaction.wallet} />}
                  </>
                ) : (
                  <>
                    {transaction.wallet && <WalletTag wallet={transaction.wallet} />}
                    <ArrowRight />
                    <WalletTag wallet={savingsTarget} />
                  </>
                )
              ) : isTransfer ? (
                <>
                  {transaction.wallet && <WalletTag wallet={transaction.wallet} />}
                  {transaction.toWallet && (
                    <>
                      <ArrowRight />
                      <WalletTag wallet={transaction.toWallet} />
                    </>
                  )}
                </>
              ) : (
                <>
                  {transaction.category ? (
                    <span className="font-semibold truncate" style={{ color: transaction.category.color }}>
                      {transaction.category.name}
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-600 shrink-0">Needs category</span>
                  )}
                  {transaction.wallet && (
                    <>
                      <span className="text-gray-300">·</span>
                      <WalletTag wallet={transaction.wallet} />
                    </>
                  )}
                </>
              )}
            </div>

            {/* Right: date + origin; swaps for actions on hover */}
            <div className="relative shrink-0 flex items-center">
              <div
                className={`text-gray-400 tabular-nums whitespace-nowrap transition-opacity ${
                  hasActions ? "group-hover:opacity-0" : ""
                }`}
              >
                {dateStr}
              </div>

              {hasActions && (
                <div className="absolute right-0 flex items-center gap-1.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity">
                  {onEdit && (
                    <button
                      onClick={() => onEdit(transaction)}
                      className="px-2 py-0.5 text-[10.5px] text-blue-600 font-semibold rounded-full bg-surface aero-sm transition-all"
                    >
                      Edit
                    </button>
                  )}
                  <button
                    onClick={handleDelete}
                    disabled={deleteMutation.isPending}
                    className="px-2 py-0.5 text-[10.5px] text-rose-600 font-semibold rounded-full bg-surface aero-sm transition-all disabled:opacity-50"
                  >
                    {deleteMutation.isPending ? "…" : "Delete"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Search+Dropdown Combobox when Uncategorized */}
      {isUncategorized && onAssignCategory && categories && categories.length > 0 && (
        <div className="pl-[52px]">
          <CategoryCombobox
            categories={categories}
            groups={groups}
            onSelect={(categoryId) => onAssignCategory(transaction.id, categoryId)}
            disabled={isUpdatingCategory}
          />
        </div>
      )}
    </div>
  );
}
