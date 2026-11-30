import { apiError, guardAdmin, json } from "@/lib/api";
import { db } from "@/lib/db";
import { startGenerationJob } from "@/lib/generation/create";
import { activityPacket, logActivity } from "@/lib/activity";

export const runtime = "nodejs";

const MODES = ["SHEET_ONLY", "SHEET_PLUS_WEB"] as const;
type Mode = (typeof MODES)[number];

/**
 * Kick a fresh APPEND job (pull new questions into an existing packet).
 * Body `{ mode }`: SHEET_ONLY skips web research + JD spillover; SHEET_PLUS_WEB
 * runs the full pipeline. The mode is saved as the packet's sourceMode.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const guard = await guardAdmin();
  if (guard.error) return guard.error;
  const body = (await req.json().catch(() => ({}))) as { mode?: unknown };
  if (body.mode !== undefined && !MODES.includes(body.mode as Mode)) {
    return apiError("mode must be SHEET_ONLY or SHEET_PLUS_WEB.", 400);
  }
  try {
    // Don't flip the mode under a job that's already running (it reads it each step).
    const active = await db.generationJob.findFirst({
      where: { packetId: params.id, status: { in: ["PENDING", "RUNNING"] } },
      select: { id: true },
    });
    if (body.mode && !active) {
      await db.packet.update({ where: { id: params.id }, data: { sourceMode: body.mode as Mode } });
    }
    const job = await startGenerationJob(params.id, guard.user.id);
    await logActivity({
      actorEmail: guard.user.email,
      action: "REGENERATION_STARTED",
      packet: await activityPacket(params.id),
    });
    return json({ jobId: job.id, status: job.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return apiError(`Could not start generation: ${message}`, 500);
  }
}
