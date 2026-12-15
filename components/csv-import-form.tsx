"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileSpreadsheet, Upload } from "lucide-react";
import type { CsvImportSummary } from "@/lib/generation/create";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { YOE_LABEL, tracksLabel } from "@/lib/labels";

type Busy = "check" | "create" | "add" | null;
type Preview = CsvImportSummary;

export function CsvImportForm() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ track: "", company: "", role: "", yoeBucket: "B2_5" });
  const [busy, setBusy] = useState<Busy>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
    setPreview(null); // the preview was for the old values
  }

  const ready = Boolean(file && form.track && form.company.trim().length >= 2 && form.role.trim().length >= 2);

  async function send(intent: "preview" | "create" | "add") {
    if (!file || !form.track) return;
    setBusy(intent === "preview" ? "check" : intent);
    setErrors([]);
    try {
      const body = new FormData();
      body.append("file", file);
      for (const [k, v] of Object.entries(form)) body.append(k, v);
      body.append("intent", intent);
      const res = await fetch("/api/packets/csv", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPreview(null);
        setErrors(data.errors ?? [data.error ?? "Something went wrong"]);
        return;
      }
      if (data.status === "done") {
        router.push(`/packets/${data.packetId}`);
        return; // keep the spinner until the page changes
      }
      setPreview(data as Preview); // preview, or "exists" (a packet appeared since the check)
    } catch (e) {
      setErrors([e instanceof Error ? e.message : "Something went wrong"]);
    }
    setBusy(null);
  }

  const total = preview?.stats.questions ?? 0;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="csv">CSV file *</Label>
        <input
          ref={fileRef}
          id="csv"
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPreview(null);
            setErrors([]);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" />
            {file ? "Choose a different file" : "Choose CSV"}
          </Button>
          {file && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <FileSpreadsheet className="h-4 w-4" />
              {file.name}
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Column A = Round (R1, Round 2, OA, HR…), column B = Question. A header row is fine.
          Questions are imported exactly as written — no AI, no cost.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="csv-track">Program *</Label>
          <Select id="csv-track" value={form.track} onChange={(e) => set("track", e.target.value)}>
            <option value="" disabled>
              Select a program…
            </option>
            <option value="ACADEMY">Academy</option>
            <option value="DEVOPS">DevOps</option>
            <option value="AIML">AI / ML</option>
            <option value="DSML">DS / ML</option>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="csv-yoe">Years of experience *</Label>
          <Select id="csv-yoe" value={form.yoeBucket} onChange={(e) => set("yoeBucket", e.target.value)}>
            <option value="LT2">Less than 2 years</option>
            <option value="B2_5">2 – 5 years</option>
            <option value="GT5">5+ years</option>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="csv-company">Company *</Label>
          <Input id="csv-company" value={form.company} onChange={(e) => set("company", e.target.value)} placeholder="e.g. Flipkart" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="csv-role">Role *</Label>
          <Input id="csv-role" value={form.role} onChange={(e) => set("role", e.target.value)} placeholder="e.g. SDE 2 / Application Engineer 2" />
        </div>
      </div>

      {errors.length > 0 && (
        <ul className="list-disc space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-3 pl-7 text-sm text-destructive">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {!preview && (
        <Button type="button" size="lg" disabled={!ready || busy !== null} loading={busy === "check"} onClick={() => send("preview")}>
          Check CSV
        </Button>
      )}

      {preview && (
        <div
          className={
            preview.existing
              ? "space-y-3 rounded-lg border border-warning/40 bg-warning/5 p-4"
              : "space-y-3 rounded-lg border border-border bg-card p-4"
          }
        >
          {preview.existing ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium">
                A packet for {form.company.trim()} — {form.role.trim()} already exists.
              </p>
              <p className="text-xs text-muted-foreground">
                {tracksLabel(preview.existing.track, preview.existing.extraTracks)} ·{" "}
                {YOE_LABEL[preview.existing.yoeBucket]} ·{" "}
                {preview.existing.status === "PUBLISHED" ? "Published" : "Draft"} ·{" "}
                {preview.existing.questionCount} questions ·{" "}
                <Link
                  href={`/packets/${preview.existing.id}`}
                  target="_blank"
                  className="text-accent underline underline-offset-2 hover:no-underline"
                >
                  open
                </Link>
              </p>
              <p className="text-xs text-muted-foreground">
                Nothing has changed. If you continue, the CSV&apos;s{" "}
                <span className="font-medium text-foreground">{total} new question{total === 1 ? "" : "s"}</span> are
                added to it, using its existing rounds and naming
                {preview.stats.alreadyInPacket
                  ? `; ${preview.stats.alreadyInPacket} already in the packet (or removed from it earlier) are skipped`
                  : ""}
                .
              </p>
            </div>
          ) : (
            <p className="text-sm font-medium">
              {total} question{total === 1 ? "" : "s"} in {preview.rounds.length} round
              {preview.rounds.length === 1 ? "" : "s"} will be imported into a new draft packet.
            </p>
          )}

          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {preview.rounds.map((r) => (
              <li key={r.name} className="flex justify-between rounded-md bg-subtle px-3 py-1.5">
                <span>{r.name}</span>
                <span className="text-muted-foreground">{r.count}</span>
              </li>
            ))}
          </ul>

          {preview.warnings.map((w) => (
            <p key={w} className="text-xs text-warning">
              {w}
            </p>
          ))}

          {preview.dropped.length > 0 && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                {preview.stats.duplicatesInFile + preview.stats.alreadyInPacket} skipped as duplicates — see which
              </summary>
              <ul className="mt-2 space-y-1">
                {preview.dropped.map((d) => (
                  <li key={d.row}>
                    Row {d.row} ({d.reason}): {d.text}
                  </li>
                ))}
                {preview.stats.duplicatesInFile + preview.stats.alreadyInPacket > preview.dropped.length && (
                  <li>…and more.</li>
                )}
              </ul>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {preview.existing ? (
              <Button
                type="button"
                disabled={busy !== null || total === 0}
                loading={busy === "add"}
                onClick={() => send("add")}
              >
                Yes, add to existing packet
              </Button>
            ) : (
              <Button type="button" disabled={busy !== null || total === 0} loading={busy === "create"} onClick={() => send("create")}>
                Create packet
              </Button>
            )}
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => setPreview(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
