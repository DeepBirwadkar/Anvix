"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { AnvixLogo, AnvixIcon } from "@/components/ui/AnvixLogo";
import {
  LayoutDashboard,
  Sparkles,
  Mic,
  MessageSquare,
  FileText,
  Brain,
  Theater,
  BarChart3,
  PenTool,
  Gem,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  User,
} from "lucide-react";

interface NavItem {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "LEARN",
    items: [
      { href: "/home", icon: LayoutDashboard, label: "Dashboard" },
      { href: "/study", icon: Sparkles, label: "AI Workspace" },
      { href: "/ada", icon: Mic, label: "ADA Voice" },
      { href: "/chat", icon: MessageSquare, label: "Chat" },
      { href: "/ocr", icon: FileText, label: "OCR & Notes" },
    ],
  },
  {
    heading: "ADAPT",
    items: [
      { href: "/memory", icon: Brain, label: "Learning Twin" },
      { href: "/scenario", icon: Theater, label: "Scenarios" },
      { href: "/evaluate", icon: BarChart3, label: "Evaluate" },
      { href: "/canvas", icon: PenTool, label: "Whiteboard" },
    ],
  },
  {
    heading: "ACCOUNT",
    items: [
      { href: "/pricing", icon: Gem, label: "Pricing" },
      { href: "/billing", icon: CreditCard, label: "Billing & Plan" },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { isCollapsed, toggleSidebar } = useSidebar();

  const displayName = user?.name || (user?.email ? user.email.split("@")[0] : "Learner");
  const userInitial = (displayName.charAt(0) || "L").toUpperCase();

  return (
    <aside
      aria-label="Application Sidebar"
      className={`hidden md:flex flex-col sticky top-0 h-screen h-[100dvh] bg-[#fffdf7] border-r-[2.5px] border-[#1d1b2e] shrink-0 select-none transition-[width] duration-300 ease-in-out z-30 ${
        isCollapsed ? "w-[76px]" : "w-[240px]"
      }`}
    >
      {/* 1. Fixed Header: Logo + Toggle Button */}
      <div className="h-16 flex items-center justify-between px-3.5 border-b-[2.5px] border-[#1d1b2e] shrink-0 bg-[#fffdf7]">
        {!isCollapsed ? (
          <>
            <Link href="/" className="flex items-center gap-2 group outline-none" title="Anvix Home">
              <AnvixLogo size={24} showWordmark={true} />
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              aria-expanded={true}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5b5670] hover:text-[#1d1b2e] hover:bg-[#fff7e8] border border-transparent hover:border-[#1d1b2e] transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e]"
              title="Collapse sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        ) : (
          <div className="w-full flex items-center justify-between px-0.5">
            <Link href="/" className="flex items-center justify-center outline-none" title="Anvix Home">
              <AnvixIcon size={24} />
            </Link>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Expand sidebar"
              aria-expanded={false}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#5b5670] hover:text-[#1d1b2e] hover:bg-[#fff7e8] border border-transparent hover:border-[#1d1b2e] transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e]"
              title="Expand sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 2. Flexible, Independently Scrollable Navigation Section */}
      <nav
        aria-label="Sidebar Navigation"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2.5 py-4 space-y-4 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-[#1d1b2e] [&::-webkit-scrollbar-thumb]:rounded-full"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="space-y-1">
            {!isCollapsed ? (
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-[#5b5670] font-mono select-none">
                {group.heading}
              </p>
            ) : (
              <div className="w-8 h-px bg-[#1d1b2e]/20 mx-auto my-2.5" />
            )}

            <div className="space-y-1">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/home" && pathname.startsWith(item.href + "/"));
                const Icon = item.icon;

                if (!isCollapsed) {
                  // Expanded Mode Item
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`h-10 px-3 rounded-xl text-[13.5px] font-semibold transition-all duration-150 flex items-center gap-3 group relative outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e] ${
                        active
                          ? "text-[#1d1b2e] bg-[#ffc53d] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e] font-bold font-display"
                          : "text-[#3c3852] hover:text-[#1d1b2e] hover:bg-[#fff7e8] border border-transparent hover:border-[#1d1b2e]"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 stroke-[2] transition-colors duration-150 ${
                          active ? "text-[#1d1b2e]" : "text-[#5b5670] group-hover:text-[#1d1b2e]"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                      {active && (
                        <span className="ml-auto w-2 h-2 rounded-full bg-[#1d1b2e] shrink-0" />
                      )}
                    </Link>
                  );
                } else {
                  // Minimized Mode Item with Tooltip
                  return (
                    <div key={item.href} className="relative flex justify-center group">
                      <Link
                        href={item.href}
                        aria-label={item.label}
                        className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-150 relative outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e] ${
                          active
                            ? "text-[#1d1b2e] bg-[#ffc53d] border-2 border-[#1d1b2e] shadow-[0_3px_0_#1d1b2e]"
                            : "text-[#3c3852] hover:text-[#1d1b2e] hover:bg-[#fff7e8] border border-transparent hover:border-[#1d1b2e]"
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 stroke-[2] transition-colors duration-150 ${
                            active ? "text-[#1d1b2e]" : "text-[#5b5670] group-hover:text-[#1d1b2e]"
                          }`}
                        />
                        {active && (
                          <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-r-full bg-[#1d1b2e]" />
                        )}
                      </Link>

                      {/* Tooltip on right */}
                      <div
                        role="tooltip"
                        className="absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#1d1b2e] border border-[#ffc53d] text-xs font-semibold text-[#fffdf7] shadow-xl opacity-0 pointer-events-none group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-50 whitespace-nowrap"
                      >
                        {item.label}
                      </div>
                    </div>
                  );
                }
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* 3. User Profile Fixed Permanently at the Bottom */}
      <div className="shrink-0 p-3 border-t-[2.5px] border-[#1d1b2e] bg-[#fff7e8]">
        {!isCollapsed ? (
          <Link
            href="/profile"
            className="flex items-center gap-3 p-2.5 rounded-xl bg-[#fffdf7] border-2 border-[#1d1b2e] hover:shadow-[0_3px_0_#1d1b2e] transition-all duration-150 group outline-none focus-visible:ring-2 focus-visible:ring-[#1d1b2e]"
            title="View Profile & Settings"
          >
            <div className="w-8 h-8 rounded-lg bg-[#ffc53d] border-2 border-[#1d1b2e] flex items-center justify-center text-[#1d1b2e] font-bold text-xs shrink-0 shadow-[1px_1px_0px_#1d1b2e]">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[#1d1b2e] text-xs font-bold truncate group-hover:underline transition-colors font-display">
                {displayName}
              </p>
              <div className="flex items-center gap-1.5 text-[#5b5670] text-[10px] truncate mt-0.5 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2fb27a] shrink-0" />
                <span>Active Learning Twin</span>
              </div>
            </div>
          </Link>
        ) : (
          <div className="flex justify-center relative group">
            <Link
              href="/profile"
              aria-label={`Profile: ${displayName}`}
              className="w-11 h-11 rounded-xl bg-[#ffffff] border-2 border-[#000000] hover:shadow-[2px_2px_0px_#000000] flex items-center justify-center text-[#000000] transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#000000]"
            >
              <span className="w-8 h-8 rounded-lg bg-[#000000] border border-[#000000] flex items-center justify-center font-bold text-xs text-white shadow-[1px_1px_0px_#000000]">
                {userInitial}
              </span>
            </Link>

            {/* Profile Tooltip */}
            <div
              role="tooltip"
              className="absolute left-full bottom-0 ml-3 px-3 py-2 rounded-lg bg-[#000000] border border-[#27272a] text-xs shadow-xl opacity-0 pointer-events-none group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity z-50 whitespace-nowrap space-y-0.5"
            >
              <p className="text-[#ffffff] font-semibold">{displayName}</p>
              <p className="text-[10px] text-[#a1a1aa] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] shrink-0" />
                <span>Active Learning Twin</span>
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
