"use client";

import { useState } from "react";
import ConfirmModal from "@/src/components/ConfirmModal";
import { useDeleteSavingsMovement, useDeleteSavingsTransaction, useDeleteTrade } from "@/src/hooks/useSavings";
import type { ActivityItem, ActivityKind } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { signedMoney } from "./ui";

const KIND: Record<ActivityKind, { label: string; glyph: string; tone: string }> = {
  DEPOSIT: { label: "Saved", glyph: "↓", tone: "bg-teal-600/12 text-teal-700" },
  WITHDRAWAL: { label: "Withdrawn", glyph: "↑", tone: "bg-slate-500/12 text-slate-700" },
  OPENING: { label: "Opening balance", glyph: "◎", tone: "bg-slate-500/12 text-slate-700" },
  YIELD: { label: "Yield", glyph: "✦", tone: "bg-emerald-600/12 text-emerald-700" },
  ADJUSTMENT: { label: "Adjustment", glyph: "±", tone: "bg-amber-500/15 text-amber-700" },
  BUY: { label: "Bought", glyph: "B", tone: "bg-blue-600/12 text-blue-700" },
  SELL: { label: "Sold", glyph: "S", tone: "bg-violet-600/12 text-violet-700" },
};

const PAGE = 15;

function describe(item: ActivityItem): string {
  if (item.trade) {
    const t = item.trade;
    return `${t.quantity.toLocaleString("es-AR", { maximumFractionDigits: 8 })} ${t.ticker} @ ${moneyFormat(t.price)}${t.fees ? ` · fees ${moneyFormat(t.fees)}` : ""}`;
  }
  if (item.wallet) {
    // Auto-generated notes ("Saved → X") just repeat what this row already says
    const note = item.note && !/^(Saved →|Withdrawn ←)/.test(item.note) ? ` · ${item.note}` : "";
    return `${item.kind === "DEPOSIT" ? "from" : "to"} ${item.wallet.name}${note}`;
  }
  return item.note ?? "";
}

export default function ActivityList({ items }: { items: ActivityItem[] }) {
  const [pending, setPending] = useState<ActivityItem | null>(null);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, PAGE);
  const delMovement = useDeleteSavingsMovement();
  const delTrade = useDeleteTrade();
  const delTx = useDeleteSavingsTransaction();
  const isPending = delMovement.isPending || delTrade.isPending || delTx.isPending;

  const confirm = () => {
    if (!pending) return;
    const done = { onSuccess: () => setPending(null) };
    if (pending.source === "movement") delMovement.mutate(pending.id, done);
    else if (pending.source === "trade") delTrade.mutate(pending.id, done);
    else delTx.mutate(pending.id, done);
  };

  if (items.length === 0) {
    return <p className="text-sm text-gray-500 py-6 text-center">No activity yet.</p>;
  }

  return (
    <>
      <ul className="flex flex-col">
        {visible.map((item) => {
          const k = KIND[item.kind];
          return (
            <li key={`${item.source}-${item.id}`} className="group flex items-center gap-3 py-2.5 border-b border-gray-300/40 last:border-0">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 ${k.tone}`} aria-hidden>
                {k.glyph}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-800">{k.label}</div>
                <div className="text-xs text-gray-500 truncate">{describe(item)}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={`text-sm font-semibold tabular-nums ${item.cashEffect >= 0 ? "text-gray-800" : "text-gray-600"}`}>{signedMoney(item.cashEffect)}</div>
                <div className="text-[11px] text-gray-500 tabular-nums">{item.date}</div>
              </div>
              <button
                type="button"
                onClick={() => setPending(item)}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-lg text-gray-400 hover:text-rose-600 transition-all"
                aria-label={`Delete ${k.label.toLowerCase()} entry`}
                title="Delete"
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {items.length > PAGE && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="self-center mt-2 px-4 py-2 rounded-xl bg-surface aero-sm text-xs font-semibold text-gray-600 transition-all"
        >
          {showAll ? "Show less" : `Show all ${items.length} entries`}
        </button>
      )}
      <ConfirmModal
        isOpen={Boolean(pending)}
        title="Delete this entry?"
        message={
          pending?.source === "transaction"
            ? "This also deletes the wallet transaction and restores the wallet's balance."
            : "This changes the account's value. It can't be undone."
        }
        confirmLabel="Delete"
        isPending={isPending}
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </>
  );
}
