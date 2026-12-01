"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallets } from "../hooks/useWallets";
import { useBudgets } from "../hooks/useBudgets";
import { moneyFormat } from "../utils/utils";
import ConfigDrawer from "./ConfigDrawer";
import { localMonth } from "@/src/utils/dates";

const IS_DEV = process.env.NODE_ENV === "development";

export default function Header() {
    const pathname = usePathname();
    const { data: wallets = [] } = useWallets();
    const [isConfigOpen, setIsConfigOpen] = useState(false);
    const [headerHeight, setHeaderHeight] = useState(88);
    const headerRef = useRef<HTMLElement>(null);

    // Measure header height on mount and resize
    useEffect(() => {
        const updateHeight = () => {
            if (headerRef.current) {
                setHeaderHeight(headerRef.current.offsetHeight);
            }
        };
        updateHeight();
        window.addEventListener("resize", updateHeight);
        return () => window.removeEventListener("resize", updateHeight);
    }, []);

    // Current month budget stats
    const currentMonthStr = localMonth();
    const { data: budgets = [] } = useBudgets(currentMonthStr);

    const expenseBudgets = budgets.filter(
        (b) => b.category?.group && ["FIXED", "VARIABLE"].includes(b.category.group) // saving isn't spending
    );
    const totalBudget = expenseBudgets.reduce((acc, b) => acc + (b.limit || 0), 0);
    const spentBudget = expenseBudgets.reduce((acc, b) => acc + (b.usage || 0), 0);

    return (
        <>
            <header 
                ref={headerRef}
                className="sticky w-full top-0 z-40 px-2 sm:px-6 py-3 aero-bar data-dev:border-t-4 data-dev:border-t-amber-400"
                data-dev={IS_DEV || undefined}
            >
                <div className="w-full max-w-[1720px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-6">
                    {/* LEFT COLUMN: Total / Spent (far left) + Stats & Budget buttons (next to center logo) */}
                    <div className="flex items-center gap-1.5 sm:gap-3 xl:gap-6 min-w-0">
                        {/* Current Month Budget: Spent / Total */}
                        <div className="hidden xl:flex flex-col items-start px-3 sm:px-4 py-1.5 bar-well shrink-0">
                            <span className="text-[9px] sm:text-[10px] text-sky-100/80 uppercase tracking-wider font-bold">
                                Spent / Limit
                            </span>
                            <div className="flex items-baseline gap-1 text-xs sm:text-sm font-display">
                                <span className={spentBudget > totalBudget && totalBudget > 0 ? "text-red-300" : "text-white"}>
                                    {moneyFormat(spentBudget)}
                                </span>
                                <span className="text-sky-200/60">/</span>
                                <span className="text-sky-200">
                                    {moneyFormat(totalBudget)}
                                </span>
                            </div>
                        </div>

                        {/* Stats Link */}
                        <Link
                            href="/stats"
                            data-on={pathname === "/stats"}
                            className="ml-auto bar-button px-1 sm:px-3 xl:px-5 py-2 font-display text-[10px] sm:text-xs xl:text-base"
                        >
                            Stats
                        </Link>

                        {/* Budget Link */}
                        <Link
                            href="/budget"
                            data-on={pathname === "/budget"}
                            className="bar-button px-1 sm:px-3 xl:px-5 py-2 font-display text-[10px] sm:text-xs xl:text-base"
                        >
                            Budget
                        </Link>
                    </div>

                    {/* CENTER COLUMN: Monkey Logo */}
                    <div className="relative flex items-center justify-center shrink-0 sm:px-4">
                        {/* Live runs a production build, so this only ever shows on the dev instance */}
                        {IS_DEV && (
                            <span
                                className="absolute -bottom-1 left-1/2 -translate-x-1/2 z-10 px-2 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-black tracking-widest pointer-events-none shadow"
                            >
                                DEV
                            </span>
                        )}
                        <Link 
                            href="/" 
                            onClick={(e) => {
                                if (pathname === "/") {
                                    e.preventDefault();
                                    window.dispatchEvent(new CustomEvent("open-quick-add"));
                                }
                            }}
                            className="orb relative flex items-center justify-center p-1 cursor-pointer"
                            title={pathname === "/" ? "Quick Transaction (Add)" : "Go to Home"}
                        >
                            <Image
                                className="w-[65px] sm:w-[80px]"
                                src="/monkey-logo.png"
                                alt="Monkey logo"
                                width={85}
                                height={85}
                                priority
                            />
                        </Link>
                    </div>

                    {/* RIGHT COLUMN: Log + Savings buttons (next to center logo) + Wallets & Config button (far right) */}
                    <div className="flex items-center gap-1.5 sm:gap-3 xl:gap-6 min-w-0">
                        {/* Log Link */}
                        <Link
                            href="/log"
                            data-on={pathname === "/log"}
                            className="bar-button px-1 sm:px-3 xl:px-5 py-2 font-display text-[10px] sm:text-xs xl:text-base"
                        >
                            Log
                        </Link>

                        {/* Savings Link */}
                        <Link
                            href="/savings"
                            data-on={pathname.startsWith("/savings")}
                            className="bar-button px-1 sm:px-3 xl:px-5 py-2 font-display text-[10px] sm:text-xs xl:text-base"
                        >
                            Savings
                        </Link>

                        <div className="ml-auto flex items-center gap-3 sm:gap-4 shrink-0">
                            {/* Compact Wallet Balance Badges (desktop) */}
                            <div className="hidden min-[1800px]:flex gap-3 items-center">
                                {wallets.map((wallet) => (
                                    <div 
                                        key={wallet.id} 
                                        className="flex flex-col items-end px-3 py-1.5 bar-well"
                                    >
                                        <span className="text-[9px] text-sky-100/80 uppercase tracking-wider font-bold">{wallet.name}</span>
                                        <span className="text-xs font-display text-white">
                                            {moneyFormat(wallet.balance)}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            {/* Settings / Config Sidebar Trigger (Toggles open/close) */}
                            <button
                                onClick={() => setIsConfigOpen((prev) => !prev)}
                                data-on={isConfigOpen}
                                className="w-7 h-8 sm:w-12 sm:h-12 bar-button flex items-center justify-center text-lg sm:text-xl"
                                title="Configuration & Settings"
                                aria-label="Configuration & Settings"
                            >
                                ⚙️
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {/* Right-Hand Config Sidebar Drawer */}
            <ConfigDrawer
                isOpen={isConfigOpen}
                onClose={() => setIsConfigOpen(false)}
                headerHeight={headerHeight}
            />
        </>
    );
}
