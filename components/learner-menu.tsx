"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { LogOut, Moon, Sun, User } from "lucide-react";

export function LearnerMenu({ email }: { email?: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  // On phones the theme toggle lives in this menu (the top bar only has the logo + menu).
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = mounted && resolvedTheme === "dark";

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground hover:bg-subtle"
      >
        <User className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-56 overflow-hidden rounded-md border border-border bg-card p-1 text-sm shadow-lg">
          {email && (
            <p className="truncate px-2 py-2 text-xs text-muted-foreground">{email}</p>
          )}
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-subtle md:hidden"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className={mounted ? undefined : "invisible"}>{isDark ? "Light mode" : "Dark mode"}</span>
          </button>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/signin" })}
            className="flex w-full items-center gap-2 rounded px-2 py-2 text-left hover:bg-subtle"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
