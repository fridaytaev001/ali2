"use client";

import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Compact icon button with a hover hint. Side: where the hint appears. */
export function IconButton({
  label,
  shortcut,
  active,
  side = "right",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; shortcut?: string; active?: boolean; side?: "right" | "top" | "bottom"; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "group/ib relative grid size-8 place-items-center rounded-[3px] text-muted-foreground transition-colors duration-100 outline-none",
        "hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-[var(--lime)] disabled:pointer-events-none disabled:opacity-35",
        active && "bg-[var(--lime)]/12 text-[var(--lime)] hover:bg-[var(--lime)]/18 hover:text-[var(--lime)]",
        className,
      )}
      {...props}
    >
      {children}
      <span
        className={cn(
          "pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-[3px] border border-border bg-popover px-2 py-1 text-[11px] font-medium text-foreground shadow-lg group-hover/ib:flex items-center gap-2",
          side === "right" && "left-full top-1/2 ml-2 -translate-y-1/2",
          side === "top" && "bottom-full left-1/2 mb-2 -translate-x-1/2",
          side === "bottom" && "top-full left-1/2 mt-2 -translate-x-1/2",
        )}
      >
        {label}
        {shortcut && <kbd className="font-mono text-[10px] text-muted-foreground">{shortcut}</kbd>}
      </span>
    </button>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">{children}</span>
      {right}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-[2px] border border-border bg-muted px-1 font-mono text-[10px] text-muted-foreground">{children}</kbd>;
}
