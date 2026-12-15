import { z } from "zod";
import { apiError, guardAdmin, json } from "@/lib/api";
import {
  blendProgram,
  findOrCreatePacket,
  findProgramMatches,
  startGenerationJob,
} from "@/lib/generation/create";
import { ALL_SOURCE_IDS } from "@/lib/web-sources";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";

const Body = z.object({
  track: z.enum(["ACADEMY", "DEVOPS", "AIML", "DSML"]),
  company: z.string().min(2).max(120),
  role: z.string().min(2).max(120),
  yoeBucket: z.enum(["LT2", "B2_5", "GT5"]),
  stack: z.string().max(120).optional(),
  location: z.string().max(80).optional(),
  jdText: z.string().max(20000).optional(),
  jdFileName: z.string().max(200).optional(),
  sourceMode: z.enum(["SHEET_ONLY", "SHEET_PLUS_WEB"]),
  webSources: z.array(z.enum(ALL_SOURCE_IDS as [string, ...string[]])).optional(),
  allowHigherCost: z.boolean().optional(),
  // How to resolve a same company + role packet under another program.
  // Omitted → if one exists, answer 409 so the admin can choose.
  resolve: z
    .discriminatedUnion("action", [
      z.object({ action: z.literal("create") }),
      z.object({ action: z.literal("blend"), packetId: z.string().min(1) }),
    ])
    .optional(),
});

export async function POST(req: Request) {
  const guard = await guardAdmin();
  if (guard.error) return guard.error;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Invalid input");
  const { resolve, ...input } = parsed.data;

  if (resolve?.action === "blend") {
    // Only blend into a packet that's actually offered for this request.
    const matches = await findProgramMatches(input);
    if (!matches.some((m) => m.id === resolve.packetId)) {
      return apiError("That packet isn't a same company + role match for another program.", 400);
    }
    const packet = await blendProgram(resolve.packetId, input.track);
    await logActivity({
      actorEmail: guard.user.email,
      action: "PROGRAM_BLENDED",
      packet,
      detail: `Added ${input.track} (requested ${input.yoeBucket})`,
    });
    return json({ packetId: packet.id, slug: packet.slug, blended: true });
  }

  if (!resolve) {
    const matches = await findProgramMatches(input);
    if (matches.length) {
      return json({ code: "PROGRAM_MATCH", matches }, { status: 409 });
    }
  }

  const { packet, created } = await findOrCreatePacket(input, guard.user.id);
  const jobStarted = await startGenerationJob(packet.id, guard.user.id);
  await logActivity({
    actorEmail: guard.user.email,
    // An existing packet reached through Create is an append, not a creation.
    action: created ? "PACKET_CREATED" : "GENERATION_STARTED",
    packet,
    detail: `${input.track} · ${input.yoeBucket} · ${input.sourceMode}`,
  });

  return json({
    packetId: packet.id,
    slug: packet.slug,
    jobId: jobStarted.id,
    created,
  });
}
