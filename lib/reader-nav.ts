import type { ReaderView } from "@/lib/prep";

/**
 * Phone section switcher: the order views are walked in, matching the desktop rail
 * (Prepare group first — Prep Kit, then Add-Ons — then the rounds).
 */
export function orderedViews(opts: { hasPrep: boolean; hasAddOns: boolean; roundCount: number }): ReaderView[] {
  const out: ReaderView[] = [];
  if (opts.hasPrep) out.push("prep");
  if (opts.hasAddOns) out.push("addons");
  for (let i = 0; i < opts.roundCount; i++) out.push(i);
  return out;
}

/** The views before / after `view` in `order` (null at the ends or if `view` isn't in it). */
export function neighbors(order: ReaderView[], view: ReaderView | null): { prev: ReaderView | null; next: ReaderView | null } {
  const i = view === null ? -1 : order.indexOf(view);
  if (i < 0) return { prev: null, next: null };
  return { prev: i > 0 ? order[i - 1] : null, next: i < order.length - 1 ? order[i + 1] : null };
}

/** Small label next to the current section: "Round 2 of 3", "Start here", "Extras". */
export function positionLabel(view: ReaderView, roundCount: number, kitSeen = false): string {
  if (view === "prep") return kitSeen ? "Prep Kit" : "Start here";
  if (view === "addons") return "Extras";
  return `Round ${view + 1} of ${roundCount}`;
}
