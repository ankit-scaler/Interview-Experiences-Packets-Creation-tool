import { z } from "zod";
import { apiError, guardAdmin, json } from "@/lib/api";
import { db } from "@/lib/db";
import { activityPacket, logActivity } from "@/lib/activity";
import { ADDONS_MAX, normalizeAddOns } from "@/lib/sections";
import { PREP_MAX, normalizePrep } from "@/lib/prep";
import { packetTracks, planRename } from "@/lib/programs";

export const runtime = "nodejs";

const Patch = z.object({
  company: z.string().trim().min(2).max(120).optional(),
  role: z.string().trim().min(2).max(120).optional(),
  stack: z.string().max(120).nullable().optional(),
  addOns: z.string().max(ADDONS_MAX).nullable().optional(),
  prepMaterial: z.string().max(PREP_MAX).nullable().optional(),
  sourceMode: z.enum(["SHEET_ONLY", "SHEET_PLUS_WEB"]).optional(),
  allowHigherCost: z.boolean().optional(),
  rounds: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().min(1).max(120),
        duration: z.string().max(60).nullable(),
        order: z.number().int().optional(),
      }),
    )
    .optional(),
});

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const guard = await guardAdmin();
  if (guard.error) return guard.error;

  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Invalid input");
  const { rounds, company, role, ...packetFields } = parsed.data;
  if (packetFields.addOns !== undefined) packetFields.addOns = normalizeAddOns(packetFields.addOns);
  if (packetFields.prepMaterial !== undefined) packetFields.prepMaterial = normalizePrep(packetFields.prepMaterial);

  // Rename: company and/or role. The learner link (slug) is deliberately left alone.
  let renamed: string | null = null;
  if (company !== undefined || role !== undefined) {
    const current = await db.packet.findUnique({ where: { id: params.id } });
    if (!current) return apiError("Packet not found.", 404);
    const next = { company: company ?? current.company, role: role ?? current.role };
    const plan = planRename(current, next);
    if (!plan.companyNorm || !plan.roleNorm) return apiError("Enter a real company and role name.");

    if (next.company !== current.company || next.role !== current.role) {
      // Another packet with the same company + role + YOE that shares a program would be a duplicate.
      const tracks = packetTracks(current);
      const clash = await db.packet.findFirst({
        where: {
          id: { not: current.id },
          companyNorm: plan.companyNorm,
          roleNorm: plan.roleNorm,
          yoeBucket: current.yoeBucket,
          OR: [{ track: { in: tracks } }, { extraTracks: { hasSome: tracks } }],
        },
        select: { id: true, company: true, role: true },
      });
      if (clash) {
        return json(
          {
            error: `A packet for ${clash.company} — ${clash.role} already exists with this program and experience level.`,
            packetId: clash.id,
          },
          409,
        );
      }
      try {
        await db.packet.update({
          where: { id: current.id },
          data: {
            company: next.company,
            role: next.role,
            companyNorm: plan.companyNorm,
            roleNorm: plan.roleNorm,
            // Matching the sheet by a different name: let the next pull rescan it
            // (the duplicate check keeps already-present questions out).
            ...(plan.normsChanged ? { lastSheetRowDate: null, extraWatermarks: {} } : {}),
          },
        });
      } catch (err) {
        if ((err as { code?: string }).code === "P2002") {
          return apiError("A packet with that company, role, program and experience level already exists.", 409);
        }
        throw err;
      }
      renamed = `name: "${current.company} — ${current.role}" → "${next.company} — ${next.role}"`;
    }
  }

  if (Object.keys(packetFields).length) {
    await db.packet.update({ where: { id: params.id }, data: packetFields });
  }
  if (rounds?.length) {
    await db.$transaction(
      rounds.map((r) =>
        db.round.update({
          where: { id: r.id },
          data: { name: r.name, duration: r.duration, ...(r.order !== undefined ? { order: r.order } : {}) },
        }),
      ),
    );
  }

  const { prepMaterial, ...otherFields } = packetFields;
  const changed = [
    ...(renamed ? [renamed] : []),
    ...Object.keys(otherFields),
    ...(rounds?.length ? [`${rounds.length} round${rounds.length === 1 ? "" : "s"}`] : []),
  ];
  const packetForLog = changed.length || prepMaterial !== undefined ? await activityPacket(params.id) : null;
  if (changed.length) {
    await logActivity({
      actorEmail: guard.user.email,
      action: "PACKET_EDITED",
      packet: packetForLog,
      detail: changed.join(", "),
    });
  }
  if (prepMaterial !== undefined) {
    await logActivity({
      actorEmail: guard.user.email,
      action: "PREP_EDITED",
      packet: packetForLog,
      detail: prepMaterial ? "Preparatory Kit updated" : "Preparatory Kit cleared",
    });
  }
  return json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const guard = await guardAdmin();
  if (guard.error) return guard.error;
  // Read identity before the delete — afterwards there is nothing left to name.
  const packet = await activityPacket(params.id);
  await db.packet.delete({ where: { id: params.id } });
  await logActivity({ actorEmail: guard.user.email, action: "PACKET_DELETED", packet });
  return json({ ok: true });
}
