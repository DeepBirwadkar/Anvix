"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

// 1. Standard shadcn / Radix UI Tabs
const RadixTabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      "inline-flex h-11 items-center justify-center rounded-xl bg-[#fff1c2] p-1 text-[#3c3852] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]",
      className
    )}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 text-[#3c3852] hover:text-[#1d1b2e] data-[state=active]:bg-[#ffc53d] data-[state=active]:text-[#1d1b2e] data-[state=active]:border-2 data-[state=active]:border-[#1d1b2e] data-[state=active]:shadow-[0_2px_0_#1d1b2e]",
      className
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-3 focus-visible:outline-none",
      className
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

// 2. Legacy array-based Tabs component for existing Anvix pages
export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

export interface TabsProps {
  tabs?: TabItem[];
  activeTab?: string;
  onChange?: (id: string) => void;
  className?: string;
  size?: "sm" | "md";
  variant?: "pill" | "underline" | "segment";
  // Support Radix Tabs props as fallback
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  children?: React.ReactNode;
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
  className = "",
  size = "md",
  variant = "segment",
  value,
  defaultValue,
  onValueChange,
  children,
  ...props
}: TabsProps) {
  // If children are passed, treat as Radix Root
  if (children) {
    return (
      <RadixTabs
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        className={className}
        {...props}
      >
        {children}
      </RadixTabs>
    );
  }

  // Otherwise render array-based tabs
  if (!tabs || !onChange) return null;

  const heightClass = size === "sm" ? "h-8 text-[13px]" : "h-10 text-sm";
  const itemPadding = size === "sm" ? "px-3" : "px-4";

  if (variant === "underline") {
    return (
      <div className={`flex items-center gap-4 border-b-2 border-[#1d1b2e]/20 overflow-x-auto no-scrollbar ${className}`}>
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`
                flex items-center gap-2 py-2.5 font-bold whitespace-nowrap transition-colors relative text-sm
                ${active ? "text-[#1d1b2e]" : "text-[#5b5670] hover:text-[#1d1b2e]"}
              `}
            >
              {tab.icon && <span className="shrink-0">{tab.icon}</span>}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#ffc53d] text-[#1d1b2e] border border-[#1d1b2e] font-bold">
                  {tab.badge}
                </span>
              )}
              {active && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#ffc53d] border-t border-[#1d1b2e]" />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`
        inline-flex items-center p-1 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]
        gap-1 overflow-x-auto max-w-full no-scrollbar select-none
        ${className}
      `}
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`
              inline-flex items-center justify-center gap-2 rounded-lg font-bold select-none
              transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer
              ${heightClass}
              ${itemPadding}
              ${
                active
                  ? "bg-[#ffc53d] text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] border-2 border-[#1d1b2e]"
                  : "text-[#3c3852] hover:text-[#1d1b2e] hover:bg-[#fffdf7] border-2 border-transparent"
              }
            `}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold ${active ? "bg-[#1d1b2e] text-[#fffdf7]" : "bg-[#fffdf7] text-[#1d1b2e] border border-[#1d1b2e]"}`}>
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export { RadixTabs, TabsList, TabsTrigger, TabsContent };
export default Tabs;
