"use client";

import { useState, useEffect } from "react";
import SkeuomorphicWalletDeck from "../components/Wallet/SkeuomorphicCard";
import BudgetOverview from "../components/Home/BudgetOverview";
import LiveTransactionFeed from "../components/Home/LiveTransactionFeed";
import SavingsTile from "../components/Home/SavingsTile";
import QuickAddTransactionModal from "../components/Home/QuickAddTransactionModal";

export default function Home() {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  // Global hotkey: 'N' or '+' opens Quick Add when not in form input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return;
      }
      if (e.key === "n" || e.key === "N" || e.key === "+") {
        e.preventDefault();
        setIsQuickAddOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Listen for open-quick-add custom event (e.g. from monkey logo click on Home)
  useEffect(() => {
    const handleOpenQuickAdd = () => setIsQuickAddOpen(true);
    window.addEventListener("open-quick-add", handleOpenQuickAdd);
    return () => window.removeEventListener("open-quick-add", handleOpenQuickAdd);
  }, []);

  return (
    <div className="flex-1 p-4 md:p-6 w-full max-w-[1720px] mx-auto pt-6 relative">
      {/* 2-Column Master Layout: Left side for Wallets, Right side for Main Dashboard */}
      <div className="w-full flex flex-col xl:flex-row gap-8 items-start">
        {/* Left Column: All Wallets stacked vertically */}
        <div className="shrink-0 w-full xl:w-[350px] flex flex-col items-center xl:items-start">
          <SkeuomorphicWalletDeck />
          <div className="mt-6">
            <SavingsTile />
          </div>
        </div>

        {/* Right Main Dashboard Area */}
        <div className="flex-1 w-full min-w-0 flex flex-col gap-8">
          {/* Top Row: Expanded Monthly Budget + Live Transaction Feed beside it when space allows */}
          <div className="w-full flex flex-col 2xl:flex-row gap-8 items-stretch">
            <div className="flex-1 w-full min-w-0">
              <BudgetOverview />
            </div>
            {/* On 2xl the feed matches the overview's height (absolute fill) and scrolls internally */}
            <div className="w-full 2xl:w-[400px] shrink-0 relative h-[600px] 2xl:h-auto">
              <div className="absolute inset-0">
                <LiveTransactionFeed onAddTransaction={() => setIsQuickAddOpen(true)} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Button (FAB) for Quick Add Transaction */}
      <div className="fixed bottom-6 right-6 z-40">
        <button
          onClick={() => setIsQuickAddOpen(true)}
          className="group flex items-center gap-3 pl-2.5 pr-4 py-2.5 rounded-full bg-surface aero-lg transition-all"
          title="Quick Transaction (Press 'N')"
        >
          <span className="w-9 h-9 rounded-full bg-blue-600 text-white shadow-[0_4px_10px_rgba(37,99,235,0.35),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center font-bold text-xl group-hover:rotate-90 transition-transform">
            +
          </span>
          <span className="text-sm font-bold text-gray-700 tracking-tight pr-1">
            Quick Add
          </span>
          <kbd className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded-md aero-in-sm text-gray-500 font-semibold">
            N
          </kbd>
        </button>
      </div>

      {/* Quick Add Modal */}
      <QuickAddTransactionModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
      />
    </div>
  );
}
