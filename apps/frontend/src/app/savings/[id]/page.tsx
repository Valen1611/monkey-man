"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ConfirmModal from "@/src/components/ConfirmModal";
import { useDeleteSavingsAccount, useSavingsAccount } from "@/src/hooks/useSavings";
import { ACCOUNT_KIND_LABEL, type Holding } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import ActivityList from "@/src/components/Savings/ActivityList";
import HoldingsTable from "@/src/components/Savings/HoldingsTable";
import { AccountFormModal, MovementModal, MoveMoneyModal, TradeModal } from "@/src/components/Savings/modals";
import { GhostButton, GoalBar, KindIcon, PrimaryButton, signedMoney } from "@/src/components/Savings/ui";

type Dialog =
  | { type: "deposit" | "withdraw" | "movement" | "edit" | "archive" }
  | { type: "trade"; side: "BUY" | "SELL"; holding?: Holding }
  | null;

export default function SavingsAccountPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, isLoading, error } = useSavingsAccount(id);
  const remove = useDeleteSavingsAccount();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);

  if (isLoading) return <div className="m-8 p-12 rounded-2xl aero-xl text-center text-sm text-gray-500">Loading…</div>;
  if (error || !data) {
    return (
      <div className="m-8 p-12 rounded-2xl aero-xl text-center text-sm text-gray-600">
        {(error as Error)?.message || "Account not found"} · <Link href="/savings" className="text-blue-600">Back to savings</Link>
      </div>
    );
  }

  const { account, activity } = data;
  const growthPct = account.contributed > 0 ? (account.growth / account.contributed) * 100 : null;
  const showHoldings = account.holdings.length > 0 || account.kind === "INVESTMENT" || account.kind === "CRYPTO";

  return (
    <div className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 pt-6 pb-16 flex flex-col gap-7">
      <Link href="/savings" className="text-xs font-semibold on-glass hover:underline w-fit">
        ← All savings
      </Link>

      {/* Header + actions */}
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl aero-in flex items-center justify-center shrink-0">
            <KindIcon kind={account.kind} size={36} />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-2xl on-glass truncate">{account.name}</h1>
            <p className="text-sm on-glass flex items-center gap-2">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: account.color }} />
              {ACCOUNT_KIND_LABEL[account.kind]}
              {account.institution ? ` · ${account.institution}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrimaryButton type="button" tone="teal" onClick={() => setDialog({ type: "deposit" })}>
            ↓ Save money
          </PrimaryButton>
          <GhostButton onClick={() => setDialog({ type: "withdraw" })}>↑ Withdraw</GhostButton>
          <GhostButton onClick={() => setDialog({ type: "trade", side: "BUY" })}>Log trade</GhostButton>
          <GhostButton onClick={() => setDialog({ type: "movement" })}>Yield / adjust</GhostButton>
          <GhostButton onClick={() => setDialog({ type: "edit" })} title="Edit account">
            ✎
          </GhostButton>
        </div>
      </div>

      {/* Key numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          { label: "Value", value: moneyFormat(account.value), hint: account.invested > 0 ? `${moneyFormat(account.cash)} cash · ${moneyFormat(account.invested)} invested` : "All in cash" },
          { label: "You put in", value: moneyFormat(account.contributed), hint: "Deposits − withdrawals + opening" },
          {
            label: "Growth",
            value: signedMoney(account.growth),
            tone: account.growth >= 0 ? "text-emerald-700" : "text-rose-700",
            hint: growthPct !== null ? `${growthPct >= 0 ? "+" : ""}${growthPct.toFixed(1)}% on what you put in` : "—",
          },
          {
            label: "Realized gains",
            value: signedMoney(account.yieldTotal + account.realized),
            tone: account.yieldTotal + account.realized >= 0 ? "text-gray-800" : "text-rose-700",
            hint:
              account.unrealized !== 0
                ? `Yield + sells · ${signedMoney(account.unrealized)} still unrealized`
                : `Yield ${moneyFormat(account.yieldTotal)} · sells ${signedMoney(account.realized)}`,
          },
        ].map((t) => (
          <div key={t.label} className="p-5 rounded-2xl bg-surface aero-lg flex flex-col gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{t.label}</span>
            <span className={`text-2xl font-semibold tracking-tight ${t.tone ?? "text-gray-800"}`}>{t.value}</span>
            <span className="text-xs text-gray-500 truncate" title={t.hint}>
              {t.hint}
            </span>
          </div>
        ))}
      </div>

      {/* Goal */}
      <section className="p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-base text-gray-800">Goal</h2>
          {account.goal && account.goalDate && (
            <span className="text-xs text-gray-500">
              by {new Date(account.goalDate + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" })}
              {account.goal.monthsLeft !== null && account.goal.monthsLeft >= 0 && ` · ${account.goal.monthsLeft} month${account.goal.monthsLeft === 1 ? "" : "s"} left`}
            </span>
          )}
        </div>
        {account.goal ? (
          <>
            <GoalBar goal={account.goal} color={account.color} />
            {!account.goal.isReached && (
              <p className="text-sm text-gray-600">
                {moneyFormat(account.goal.remaining)} to go
                {account.goal.monthlyNeeded !== null && !account.goal.isOverdue && (
                  <>
                    {" "}— about <strong className="font-semibold text-gray-800">{moneyFormat(Math.ceil(account.goal.monthlyNeeded))}</strong> a month.
                  </>
                )}
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-gray-500">Set a target amount (and optionally a date) to track progress and how much to save each month.</p>
            <GhostButton onClick={() => setDialog({ type: "edit" })}>Set a goal</GhostButton>
          </div>
        )}
      </section>

      {/* Holdings */}
      {showHoldings && (
        <section className="p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base text-gray-800">Holdings</h2>
              <p className="text-xs text-gray-500 mt-1">Prices are entered manually. Click a price to update it.</p>
            </div>
            <GhostButton onClick={() => setDialog({ type: "trade", side: "BUY" })}>+ Log trade</GhostButton>
          </div>
          {account.holdings.length === 0 ? (
            <p className="text-sm text-gray-500 py-4 text-center">No assets yet. Log your first buy.</p>
          ) : (
            <HoldingsTable holdings={account.holdings} onTrade={(side, holding) => setDialog({ type: "trade", side, holding })} />
          )}
        </section>
      )}

      {/* Activity */}
      <section className="p-6 rounded-2xl bg-surface aero-xl flex flex-col gap-3">
        <h2 className="font-display text-base text-gray-800">Activity</h2>
        <ActivityList items={activity} />
      </section>

      {account.notes && (
        <section className="p-5 rounded-2xl aero-in-sm text-sm text-gray-600 whitespace-pre-wrap">{account.notes}</section>
      )}

      <div className="flex justify-end">
        <button type="button" onClick={() => setDialog({ type: "archive" })} className="text-xs font-semibold on-glass hover:text-rose-600">
          {activity.length ? "Archive account" : "Delete account"}
        </button>
      </div>

      {/* Dialogs (mounted on demand so their forms start fresh) */}
      {dialog?.type === "deposit" && <MoveMoneyModal open onClose={close} account={account} direction="deposit" />}
      {dialog?.type === "withdraw" && <MoveMoneyModal open onClose={close} account={account} direction="withdraw" />}
      {dialog?.type === "trade" && <TradeModal open onClose={close} account={account} initial={{ side: dialog.side, holding: dialog.holding }} />}
      {dialog?.type === "movement" && <MovementModal open onClose={close} account={account} />}
      {dialog?.type === "edit" && <AccountFormModal open onClose={close} account={account} />}
      <ConfirmModal
        isOpen={dialog?.type === "archive"}
        title={activity.length ? "Archive this account?" : "Delete this account?"}
        message={
          activity.length
            ? "It disappears from your savings, but its history and linked transactions are kept."
            : "It has no activity, so it will be removed for good."
        }
        confirmLabel={activity.length ? "Archive" : "Delete"}
        isPending={remove.isPending}
        onConfirm={() => remove.mutate(account.id, { onSuccess: () => router.push("/savings") })}
        onCancel={close}
      />
    </div>
  );
}
