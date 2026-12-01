"use client";

import { FormEvent, useState } from "react";
import { useWallets } from "@/src/hooks/useWallets";
import {
  useAddSavingsMovement,
  useAddTrade,
  useCreateSavingsAccount,
  useSavingsTransfer,
  useUpdateSavingsAccount,
} from "@/src/hooks/useSavings";
import {
  ACCOUNT_KIND_LABEL,
  ASSET_TYPE_LABEL,
  type AccountKind,
  type AssetType,
  type Holding,
  type SavingsAccount,
} from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { ACCOUNT_COLORS, ChoiceRow, ErrorText, Field, KindIcon, Modal, PrimaryButton, inputClass, today } from "./ui";

const num = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(",", ".")));

// ─── Create / edit account ────────────────────────────────────────────────────

export function AccountFormModal({ open, onClose, account }: { open: boolean; onClose: () => void; account?: SavingsAccount }) {
  const editing = Boolean(account);
  const [name, setName] = useState(account?.name ?? "");
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? "SAVINGS");
  const [color, setColor] = useState(account?.color ?? ACCOUNT_COLORS[0]);
  const [institution, setInstitution] = useState(account?.institution ?? "");
  const [goalAmount, setGoalAmount] = useState(account?.goalAmount ? String(account.goalAmount) : "");
  const [goalDate, setGoalDate] = useState(account?.goalDate ?? "");
  const [opening, setOpening] = useState("");
  const [notes, setNotes] = useState(account?.notes ?? "");
  const create = useCreateSavingsAccount();
  const update = useUpdateSavingsAccount();
  const mutation = editing ? update : create;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const goal = goalAmount ? num(goalAmount) : null;
    const payload = {
      name: name.trim(),
      kind,
      color,
      institution: institution.trim(),
      goalAmount: goal && goal > 0 ? goal : null,
      goalDate: goal && goalDate ? goalDate : null,
      notes: notes.trim(),
    };
    const done = { onSuccess: () => onClose() };
    if (editing) update.mutate({ id: account!.id, ...payload }, done);
    else create.mutate({ ...payload, openingBalance: opening ? num(opening) || 0 : 0 }, done);
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? "Edit savings account" : "New savings account"} subtitle="Where your saved money lives: a bank savings account, a fixed-term deposit, a broker…">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Name">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Emergency fund" autoFocus required />
        </Field>
        <Field label="Type">
          <ChoiceRow
            value={kind}
            onChange={setKind}
            options={(Object.keys(ACCOUNT_KIND_LABEL) as AccountKind[]).map((k) => ({ value: k, label: ACCOUNT_KIND_LABEL[k], icon: <KindIcon kind={k} size={18} /> }))}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Institution (optional)">
            <input className={inputClass} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. Santander, IOL, Binance" />
          </Field>
          <Field label="Color">
            <div className="flex flex-wrap gap-2 py-1.5">
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-full transition-transform ${color === c ? "scale-110 ring-2 ring-offset-2 ring-offset-white" : "hover:scale-110"}`}
                  style={{ backgroundColor: c, ["--tw-ring-color" as string]: c }}
                />
              ))}
            </div>
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Goal amount (optional)">
            <input className={inputClass} inputMode="decimal" value={goalAmount} onChange={(e) => setGoalAmount(e.target.value)} placeholder="e.g. 1000000" />
          </Field>
          <Field label="Goal date (optional)">
            <input type="date" className={inputClass} value={goalDate} onChange={(e) => setGoalDate(e.target.value)} disabled={!goalAmount} />
          </Field>
        </div>
        {!editing && (
          <Field label="Already saved here (optional)" hint="Money in this account before you started tracking it. Not counted as “saved” in stats.">
            <input className={inputClass} inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
          </Field>
        )}
        <Field label="Notes (optional)">
          <textarea className={`${inputClass} min-h-[64px] resize-y`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorText error={mutation.error} />
        <div className="flex justify-end">
          <PrimaryButton disabled={mutation.isPending || !name.trim()}>{editing ? "Save changes" : "Create account"}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

// ─── Move money between a wallet and savings ─────────────────────────────────

export function MoveMoneyModal({
  open,
  onClose,
  account,
  direction,
}: {
  open: boolean;
  onClose: () => void;
  account: SavingsAccount;
  direction: "deposit" | "withdraw";
}) {
  const { data: wallets = [] } = useWallets();
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const transfer = useSavingsTransfer();
  const isDeposit = direction === "deposit";
  const selectedWallet = walletId || wallets[0]?.id || "";
  const value = num(amount);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!(value > 0) || !selectedWallet) return;
    transfer.mutate(
      { accountId: account.id, direction, walletId: selectedWallet, amount: value, date, note: note.trim() || undefined },
      { onSuccess: () => onClose() }
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isDeposit ? `Save into ${account.name}` : `Withdraw from ${account.name}`}
      subtitle={isDeposit ? "Moves money out of a wallet. It counts as saved, not as spending." : `Brings money back to a wallet. Available cash here: ${moneyFormat(account.cash)}`}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Amount">
          <input className={`${inputClass} text-lg font-semibold`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" autoFocus required />
        </Field>
        <Field label={isDeposit ? "From wallet" : "To wallet"}>
          <div className="grid grid-cols-2 gap-2">
            {wallets.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setWalletId(w.id)}
                aria-pressed={selectedWallet === w.id}
                className={`p-2.5 rounded-xl text-left transition-all ${selectedWallet === w.id ? "aero-in-sm" : "aero-sm"}`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-gray-800 truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: w.color }} />
                  {w.name}
                </span>
                <span className="text-[11px] text-gray-500 tabular-nums">{moneyFormat(w.balance)}</span>
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note (optional)">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {!isDeposit && value > account.cash && (
          <p className="text-xs text-amber-700 px-1">That’s more than the cash in this account. Sell assets first, or it will go negative.</p>
        )}
        <ErrorText error={transfer.error} />
        <div className="flex justify-end">
          <PrimaryButton tone={isDeposit ? "teal" : "blue"} disabled={transfer.isPending || !(value > 0) || !selectedWallet}>
            {isDeposit ? "Save" : "Withdraw"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

// ─── Buy / sell an asset ──────────────────────────────────────────────────────

export function TradeModal({
  open,
  onClose,
  account,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  account: SavingsAccount;
  initial?: { side: "BUY" | "SELL"; holding?: Holding };
}) {
  const [side, setSide] = useState<"BUY" | "SELL">(initial?.side ?? "BUY");
  const [assetType, setAssetType] = useState<AssetType>(initial?.holding?.assetType ?? "CEDEAR");
  const [ticker, setTicker] = useState(initial?.holding?.ticker ?? "");
  const [assetName, setAssetName] = useState(initial?.holding?.assetName ?? "");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState(initial?.holding?.price ? String(initial.holding.price) : "");
  const [fees, setFees] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const addTrade = useAddTrade();

  const q = num(quantity);
  const p = num(price);
  const f = fees ? num(fees) : 0;
  const total = q > 0 && p >= 0 ? q * p + (side === "BUY" ? f : -f) : null;
  const held = account.holdings.find((h) => h.ticker === ticker.trim().toUpperCase())?.quantity ?? 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!(q > 0) || !(p >= 0) || !ticker.trim()) return;
    addTrade.mutate(
      {
        accountId: account.id,
        side,
        assetType,
        ticker: ticker.trim(),
        assetName: assetName.trim() || undefined,
        quantity: q,
        price: p,
        fees: f || 0,
        date,
        note: note.trim() || undefined,
      },
      { onSuccess: () => onClose() }
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Log a trade" subtitle={`Cash in ${account.name}: ${moneyFormat(account.cash)}`} width="max-w-lg">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ChoiceRow
          value={side}
          onChange={setSide}
          options={[
            { value: "BUY", label: "Buy" },
            { value: "SELL", label: "Sell" },
          ]}
        />
        <Field label="Asset type">
          <ChoiceRow value={assetType} onChange={setAssetType} options={(Object.keys(ASSET_TYPE_LABEL) as AssetType[]).map((k) => ({ value: k, label: ASSET_TYPE_LABEL[k] }))} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr] gap-4">
          <Field label="Ticker" hint={side === "SELL" && ticker ? `You hold ${held}` : undefined}>
            <input
              className={`${inputClass} uppercase`}
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="AAPL, AL30, BTC…"
              list="held-tickers"
              required
            />
            <datalist id="held-tickers">
              {account.holdings.map((h) => (
                <option key={h.ticker} value={h.ticker} />
              ))}
            </datalist>
          </Field>
          <Field label="Name (optional)">
            <input className={inputClass} value={assetName} onChange={(e) => setAssetName(e.target.value)} placeholder="Apple Inc." />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Quantity">
            <input className={inputClass} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </Field>
          <Field label="Price / unit">
            <input className={inputClass} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required />
          </Field>
          <Field label="Fees">
            <input className={inputClass} inputMode="decimal" value={fees} onChange={(e) => setFees(e.target.value)} placeholder="0" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note (optional)">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {total !== null && (
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl aero-in-sm text-sm">
            <span className="text-gray-500">{side === "BUY" ? "Cash out of the account" : "Cash into the account"}</span>
            <span className="font-semibold text-gray-800 tabular-nums">{moneyFormat(total)}</span>
          </div>
        )}
        {side === "BUY" && total !== null && total > account.cash && (
          <p className="text-xs text-amber-700 px-1">That’s more than the account’s cash. Save money into it first, or its cash goes negative.</p>
        )}
        <ErrorText error={addTrade.error} />
        <div className="flex justify-end">
          <PrimaryButton disabled={addTrade.isPending || !(q > 0) || !(p >= 0) || !ticker.trim()}>{side === "BUY" ? "Log buy" : "Log sell"}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

// ─── Yield / adjustment ───────────────────────────────────────────────────────

export function MovementModal({ open, onClose, account }: { open: boolean; onClose: () => void; account: SavingsAccount }) {
  const [type, setType] = useState<"YIELD" | "ADJUSTMENT">("YIELD");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const add = useAddSavingsMovement();
  const value = num(amount);
  const valid = type === "YIELD" ? value > 0 : !isNaN(value) && value !== 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    add.mutate({ accountId: account.id, type, amount: value, date, note: note.trim() || undefined }, { onSuccess: () => onClose() });
  };

  return (
    <Modal open={open} onClose={onClose} title="Record yield or adjustment" subtitle="Changes this account’s value without touching your wallets.">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ChoiceRow
          value={type}
          onChange={setType}
          options={[
            { value: "YIELD", label: "Yield (interest, dividends)" },
            { value: "ADJUSTMENT", label: "Adjustment (±)" },
          ]}
        />
        <Field label="Amount" hint={type === "ADJUSTMENT" ? "Use a negative number to reduce the balance (e.g. a fee)." : undefined}>
          <input className={`${inputClass} text-lg font-semibold`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" autoFocus required />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note (optional)">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <ErrorText error={add.error} />
        <div className="flex justify-end">
          <PrimaryButton disabled={add.isPending || !valid}>Record</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
