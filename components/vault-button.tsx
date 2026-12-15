"use client";

import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

const VAULT_URL = "https://scaler-ie.vercel.app/";

/** Log the click (best effort) and open the vault in a new tab. */
export function openVault(slug?: string) {
  fetch("/api/vault-click", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug }),
    keepalive: true,
  }).catch(() => {});
  window.open(VAULT_URL, "_blank", "noopener");
}

/**
 * Interview Vault CTA. Default = the desktop rail card; `compact` = the shorter
 * phone card under the title (≈110px tall).
 */
export function VaultCard({ slug, compact = false }: { slug?: string; compact?: boolean }) {
  return (
    <div className={cn("bg-vault text-vault-foreground", compact ? "rounded-xl px-3 py-2.5" : "rounded-xl p-3.5")}>
      <p className={cn("font-bold uppercase tracking-[0.14em] opacity-90", compact ? "text-[11px] leading-[1.1]" : "text-[11px]")}>
        Interview vault
      </p>
      <p className={cn("mt-0.5 font-bold", compact ? "text-base leading-[1.2]" : "text-[15px] leading-tight")}>
        500+ companies × roles
      </p>
      <p className={cn("mt-0.5 opacity-90", compact ? "text-xs leading-tight" : "text-xs")}>
        Questions, assignments and prep material
      </p>
      <button
        type="button"
        onClick={() => openVault(slug)}
        className={cn(
          "group inline-flex items-center rounded-md bg-background font-bold text-foreground transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-foreground",
          compact ? "mt-2 h-8 gap-1.5 px-3 text-[13px]" : "mt-2.5 h-8 gap-1.5 px-3 text-[13px]",
        )}
      >
        Open vault
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-[3px]" />
      </button>
    </div>
  );
}
