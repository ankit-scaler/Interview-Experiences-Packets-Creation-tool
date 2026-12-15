import type { Track, YoeBucket } from "@prisma/client";
import { normalizeCompany, normalizeRole } from "@/lib/normalize";

/** Minimal packet shape for program matching. */
export interface ProgramPacket {
  track: Track;
  extraTracks: Track[];
  companyNorm: string;
  roleNorm: string;
  yoeBucket: YoeBucket;
}

export interface ProgramRequest {
  track: Track;
  companyNorm: string;
  roleNorm: string;
  yoeBucket: YoeBucket;
}

export function packetTracks(p: { track: Track; extraTracks: Track[] }): Track[] {
  return [p.track, ...p.extraTracks.filter((t) => t !== p.track)];
}

/** Same company + role + YOE, and the requested program is already on the packet. */
export function isExactMatch(p: ProgramPacket, req: ProgramRequest): boolean {
  return (
    p.companyNorm === req.companyNorm &&
    p.roleNorm === req.roleNorm &&
    p.yoeBucket === req.yoeBucket &&
    packetTracks(p).includes(req.track)
  );
}

/**
 * Packets the admin should be offered instead of a new one: same company + role
 * (any YOE) that don't have the requested program yet. Empty when an exact match
 * exists — that one is reused as before.
 */
export function programMatches<T extends ProgramPacket>(packets: T[], req: ProgramRequest): T[] {
  if (packets.some((p) => isExactMatch(p, req))) return [];
  return packets.filter(
    (p) =>
      p.companyNorm === req.companyNorm &&
      p.roleNorm === req.roleNorm &&
      !packetTracks(p).includes(req.track),
  );
}

/**
 * Per-program sheet watermark (epoch ms) for an APPEND pull. The primary program
 * uses `lastSheetRowDate`; blended programs use `extraWatermarks`, starting at 0
 * so their existing rows are pulled the first time.
 */
export function trackWatermark(
  track: Track,
  p: { track: Track; lastSheetRowDate: Date | null; extraWatermarks: unknown },
): number {
  if (track === p.track) return p.lastSheetRowDate?.getTime() ?? 0;
  const map = (p.extraWatermarks ?? {}) as Record<string, unknown>;
  const v = map[track];
  return typeof v === "number" ? v : 0;
}

/**
 * Renaming a packet's company / role. `normsChanged` is false for a casing or
 * spacing fix ("amazon" → "Amazon"), which doesn't change what the sheet matches,
 * so the pull watermarks only need resetting when it's true.
 */
export function planRename(
  current: { companyNorm: string; roleNorm: string },
  next: { company: string; role: string },
) {
  const companyNorm = normalizeCompany(next.company);
  const roleNorm = normalizeRole(next.role);
  return {
    companyNorm,
    roleNorm,
    normsChanged: companyNorm !== current.companyNorm || roleNorm !== current.roleNorm,
  };
}
