"use client";

import { useState } from "react";
import { useSetQuote } from "@/src/hooks/useSavings";
import { ASSET_TYPE_LABEL, type Holding } from "@/src/services/savingsService";
import { moneyFormat } from "@/src/utils/utils";
import { signedMoney } from "./ui";

const qtyFormat = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 8 });

function PriceCell({ holding }: { holding: Holding }) {
  const setQuote = useSetQuote();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");

  const save = () => {
    const price = Number(value.replace(",", "."));
    if (!isNaN(price) && price >= 0 && value.trim() !== "") {
      setQuote.mutate({ ticker: holding.ticker, price }, { onSuccess: () => setEditing(false) });
    } else setEditing(false);
  };

  if (editing) {
    return (
      <input
        autoFocus
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setEditing(false);
        }}
        className="w-28 px-2 py-1 rounded-lg aero-in-sm bg-surface text-right text-xs outline-none tabular-nums"
        aria-label={`Current price of ${holding.ticker}`}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        setValue(holding.price !== null ? String(holding.price) : "");
        setEditing(true);
      }}
      title={holding.priceUpdatedAt ? `Updated ${new Date(holding.priceUpdatedAt).toLocaleString()}. Click to update` : "No price yet: click to set one"}
      className="group inline-flex items-center gap-1 tabular-nums hover:text-blue-600"
    >
      {holding.price !== null ? moneyFormat(holding.price) : <span className="text-amber-700">Set price</span>}
      <span className="opacity-0 group-hover:opacity-100 text-[10px]" aria-hidden>
        ✎
      </span>
    </button>
  );
}

export default function HoldingsTable({ holdings, onTrade }: { holdings: Holding[]; onTrade: (side: "BUY" | "SELL", h: Holding) => void }) {
  const open = holdings.filter((h) => h.quantity > 0);
  const closed = holdings.filter((h) => h.quantity <= 0 && h.realized !== 0);

  return (
    <div className="overflow-x-auto custom-scrollbar -mx-1 px-1">
      <table className="w-full text-sm min-w-[720px]">
        <thead>
          <tr className="text-[10.5px] uppercase tracking-wider text-gray-500">
            {["Asset", "Qty", "Avg cost", "Price", "Value", "Unrealized", "Realized", ""].map((h, i) => (
              <th key={h || i} className={`py-2 px-2 font-semibold border-b border-gray-300/70 ${i === 0 ? "text-left" : "text-right"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...open, ...closed].map((h) => {
            const pct = h.costBasis > 0 ? (h.unrealized / h.costBasis) * 100 : null;
            const isClosed = h.quantity <= 0;
            return (
              <tr key={h.ticker} className={`border-b border-gray-300/40 last:border-0 ${isClosed ? "opacity-60" : ""}`}>
                <td className="py-2.5 px-2">
                  <div className="font-semibold text-gray-800">{h.ticker}</div>
                  <div className="text-[11px] text-gray-500 truncate max-w-[180px]">
                    {ASSET_TYPE_LABEL[h.assetType]}
                    {h.assetName ? ` · ${h.assetName}` : ""}
                    {isClosed ? " · closed" : ""}
                  </div>
                </td>
                <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{qtyFormat(h.quantity)}</td>
                <td className="py-2.5 px-2 text-right tabular-nums text-gray-700">{isClosed ? "—" : moneyFormat(h.avgCost)}</td>
                <td className="py-2.5 px-2 text-right text-gray-700">{isClosed ? "—" : <PriceCell holding={h} />}</td>
                <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-gray-800">{isClosed ? "—" : moneyFormat(h.marketValue)}</td>
                <td className={`py-2.5 px-2 text-right tabular-nums ${h.unrealized >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {isClosed ? "—" : (
                    <>
                      {signedMoney(h.unrealized)}
                      {pct !== null && <div className="text-[11px] opacity-80">{pct >= 0 ? "+" : ""}{pct.toFixed(1)}%</div>}
                    </>
                  )}
                </td>
                <td className={`py-2.5 px-2 text-right tabular-nums ${h.realized > 0 ? "text-emerald-700" : h.realized < 0 ? "text-rose-700" : "text-gray-400"}`}>
                  {h.realized ? signedMoney(h.realized) : "—"}
                </td>
                <td className="py-2.5 px-2 text-right whitespace-nowrap">
                  <button type="button" onClick={() => onTrade("BUY", h)} className="text-xs font-semibold text-blue-600 hover:underline px-1.5">
                    Buy
                  </button>
                  {!isClosed && (
                    <button type="button" onClick={() => onTrade("SELL", h)} className="text-xs font-semibold text-gray-600 hover:underline px-1.5">
                      Sell
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
