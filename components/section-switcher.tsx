"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { neighbors, positionLabel } from "@/lib/reader-nav";
import type { ReaderView } from "@/lib/prep";
import { openVault } from "@/components/vault-button";
import { Skeleton } from "@/components/ui/skeleton";

export interface SwitcherItem {
  view: ReaderView;
  group: "prepare" | "rounds";
  label: string;
  /** 0–100 progress; 100 shows a check. */
  pct: number;
  /** Right-aligned text, e.g. a question count. */
  count?: number;
  /** Highlighted tag, e.g. "Start here". */
  tag?: string;
}

function Ring({ pct, current }: { pct: number; current: boolean }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 bg-background",
        p >= 100 ? "border-accent bg-accent text-accent-foreground" : p > 0 || current ? "border-accent" : "border-border",
      )}
      style={p > 0 && p < 100 ? { background: `conic-gradient(hsl(var(--accent)) ${p}%, hsl(var(--background)) 0)` } : undefined}
    >
      {p >= 100 && <Check className="h-3 w-3" strokeWidth={3} />}
    </span>
  );
}

const ARROW =
  "grid h-12 w-12 shrink-0 place-items-center text-foreground transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:text-muted-foreground/40 disabled:hover:bg-transparent";

/**
 * Phone-only sticky section bar: ‹ [current section ▾] ›, plus a bottom sheet
 * listing every section (Prepare, Rounds) and a Vault shortcut.
 */
export function SectionSwitcher({
  items,
  view,
  roundCount,
  slug,
  onSelect,
}: {
  items: SwitcherItem[];
  view: ReaderView | null;
  roundCount: number;
  slug: string;
  onSelect: (v: ReaderView) => void;
}) {
  const [open, setOpen] = useState(false);
  const order = items.map((i) => i.view);
  const { prev, next } = neighbors(order, view);
  const current = items.find((i) => i.view === view);
  const prepare = items.filter((i) => i.group === "prepare");
  const rounds = items.filter((i) => i.group === "rounds");

  const pick = (v: ReaderView) => {
    setOpen(false);
    onSelect(v);
  };

  const row = (i: SwitcherItem) => {
    const on = i.view === view;
    return (
      <button
        key={String(i.view)}
        type="button"
        onClick={() => pick(i.view)}
        aria-current={on ? "true" : undefined}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[15px] transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          on ? "bg-accent/10 font-extrabold" : "font-semibold",
        )}
      >
        <Ring pct={i.pct} current={on} />
        <span className="min-w-0 flex-1 truncate">{i.label}</span>
        {i.tag && <span className="rounded-full bg-highlight px-2 text-[10.5px] font-bold text-highlight-foreground">{i.tag}</span>}
        {i.count !== undefined && (
          <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">{i.count}</span>
        )}
      </button>
    );
  };

  return (
    <div className="sticky top-[55px] z-20 -mx-4 border-b border-border bg-background/95 backdrop-blur md:hidden">
      <div className="flex items-stretch">
        <button type="button" aria-label="Previous section" disabled={prev === null} onClick={() => prev !== null && onSelect(prev)} className={ARROW}>
          <ChevronLeft className="h-5 w-5" />
        </button>

        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger
            disabled={view === null}
            aria-label="Choose section"
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 px-1 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {view === null || !current ? (
              <Skeleton className="h-8 w-40" />
            ) : (
              <>
                <span className="min-w-0 text-center">
                  <span className="block truncate text-[15px] font-extrabold leading-tight">{current.label}</span>
                  <span className="block text-[11px] font-semibold leading-tight text-muted-foreground">
                    {positionLabel(view, roundCount, current.pct > 0)}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
              </>
            )}
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
            <Dialog.Content
              className="learner fixed inset-x-0 bottom-0 z-50 max-h-[80vh] overflow-y-auto rounded-t-2xl border-t border-border bg-card px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-foreground focus:outline-none"
              aria-describedby={undefined}
            >
              <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-border" />
              <Dialog.Title className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground">
                Sections
              </Dialog.Title>
              {prepare.length > 0 && (
                <div className="mb-2">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-warning">Prepare</p>
                  {prepare.map(row)}
                </div>
              )}
              {rounds.length > 0 && (
                <div className="mb-2">
                  <p className="px-3 pb-1 pt-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-warning">Rounds</p>
                  {rounds.map(row)}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  openVault(slug);
                }}
                className="mt-1 flex min-h-12 w-full items-center gap-3 rounded-lg bg-vault px-3 text-left text-[15px] font-bold text-vault-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1">
                  Interview vault
                  <span className="block text-xs font-normal opacity-90">500+ companies × roles</span>
                </span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <button type="button" aria-label="Next section" disabled={next === null} onClick={() => next !== null && onSelect(next)} className={ARROW}>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
