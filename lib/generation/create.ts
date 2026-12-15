import type { SourceMode, Track, YoeBucket } from "@prisma/client";
import { db, withDbRetry } from "@/lib/db";
import { normalizeCompany, normalizeRole } from "@/lib/normalize";
import { makePacketSlug } from "@/lib/slug";
import { packetTracks, programMatches } from "@/lib/programs";
import { buildCsvRounds, parseCsv, type CsvBuild, type CsvExisting } from "@/lib/csv-import";
import { persistRounds, runStep } from "./runner";

export interface CreatePacketInput {
  track: Track;
  company: string;
  role: string;
  yoeBucket: YoeBucket;
  stack?: string;
  location?: string;
  jdText?: string;
  jdFileName?: string;
  sourceMode: SourceMode;
  webSources?: string[];
  allowHigherCost?: boolean;
}

/** Exact match: same company + role + YOE, and the program is the packet's own or one blended into it. */
export async function findExactPacket(
  input: Pick<CreatePacketInput, "track" | "company" | "role" | "yoeBucket">,
) {
  return db.packet.findFirst({
    where: {
      companyNorm: normalizeCompany(input.company),
      roleNorm: normalizeRole(input.role),
      yoeBucket: input.yoeBucket,
      OR: [{ track: input.track }, { extraTracks: { has: input.track } }],
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Idempotent per (track, company, role, yoe): returns the existing packet if one
 * matches, otherwise creates a DRAFT. `created` tells the caller which happened.
 */
export async function findOrCreatePacket(input: CreatePacketInput, userId: string) {
  const companyNorm = normalizeCompany(input.company);
  const roleNorm = normalizeRole(input.role);

  const existing = await findExactPacket(input);

  if (existing) {
    // Refresh request-level inputs that can legitimately change on a re-run.
    const updated = await db.packet.update({
      where: { id: existing.id },
      data: {
        stack: input.stack || existing.stack,
        sourceMode: input.sourceMode,
        webSources: input.webSources ?? existing.webSources,
        jdText: input.jdText ?? existing.jdText,
        jdFileName: input.jdFileName ?? existing.jdFileName,
        allowHigherCost: input.allowHigherCost ?? existing.allowHigherCost,
      },
    });
    return { packet: updated, created: false };
  }

  const slug = await makePacketSlug({
    company: input.company,
    role: input.role,
    track: input.track,
    yoeBucket: input.yoeBucket,
  });

  const packet = await db.packet.create({
    data: {
      slug,
      track: input.track,
      company: input.company.trim(),
      companyNorm,
      role: input.role.trim(),
      roleNorm,
      yoeBucket: input.yoeBucket,
      stack: input.stack?.trim() || null,
      location: input.location?.trim() || "India",
      jdText: input.jdText || null,
      jdFileName: input.jdFileName || null,
      sourceMode: input.sourceMode,
      webSources: input.webSources ?? [],
      allowHigherCost: input.allowHigherCost ?? false,
      createdById: userId,
    },
  });
  return { packet, created: true };
}

/**
 * Packets with the same company + role under a different program (any YOE),
 * offered to the admin before a new packet is created. Empty if an exact match exists.
 */
export async function findProgramMatches(input: Pick<CreatePacketInput, "track" | "company" | "role" | "yoeBucket">) {
  const req = {
    track: input.track,
    companyNorm: normalizeCompany(input.company),
    roleNorm: normalizeRole(input.role),
    yoeBucket: input.yoeBucket,
  };
  const packets = await db.packet.findMany({
    where: { companyNorm: req.companyNorm, roleNorm: req.roleNorm },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      slug: true,
      company: true,
      role: true,
      track: true,
      extraTracks: true,
      companyNorm: true,
      roleNorm: true,
      yoeBucket: true,
      status: true,
      _count: { select: { questions: { where: { status: "ACTIVE" } } } },
    },
  });
  return programMatches(packets, req).map((p) => ({
    id: p.id,
    slug: p.slug,
    company: p.company,
    role: p.role,
    track: p.track,
    extraTracks: p.extraTracks,
    yoeBucket: p.yoeBucket,
    status: p.status,
    questionCount: p._count.questions,
  }));
}

/** Attach a program to an existing packet. Nothing else on the packet changes. */
export async function blendProgram(packetId: string, track: Track) {
  const packet = await db.packet.findUnique({ where: { id: packetId } });
  if (!packet) throw new Error("Packet not found.");
  if (packetTracks(packet).includes(track)) return packet;
  return db.packet.update({
    where: { id: packetId },
    data: { extraTracks: { push: track } },
  });
}

/** Create a fresh generation job for a packet (INITIAL if empty, else APPEND). */
export async function startGenerationJob(packetId: string, userId: string) {
  return withDbRetry(async () => {
    const packet = await db.packet.findUnique({ where: { id: packetId }, select: { id: true } });
    if (!packet) throw new Error("Packet not found.");

    const count = await db.question.count({ where: { packetId } });

    // Reclaim a job that got stranded (a step timed out and the browser stopped
    // driving it) so "Pull new questions" isn't blocked forever.
    const stale = new Date(Date.now() - 10 * 60_000);
    await db.generationJob.updateMany({
      where: { packetId, status: { in: ["PENDING", "RUNNING"] }, startedAt: { lt: stale } },
      data: { status: "FAILED", error: "Timed out — superseded by a new run." },
    });

    const running = await db.generationJob.findFirst({
      where: { packetId, status: { in: ["PENDING", "RUNNING"] } },
    });
    if (running) return running;

    return db.generationJob.create({
      data: {
        packetId,
        kind: count > 0 ? "APPEND" : "INITIAL",
        status: "PENDING",
        step: "LOAD_SHEET",
        stepLabel: "Queued",
        triggeredById: userId,
      },
    });
  });
}

/** Drive a job to completion in-process (dev / cron / tests). */
export async function runJobToCompletion(jobId: string, maxSteps = 12) {
  for (let i = 0; i < maxSteps; i++) {
    // eslint-disable-next-line no-await-in-loop
    const step = await runStep(jobId);
    if (step === "DONE") return;
  }
}

// --- CSV import ------------------------------------------------------------

export interface CsvImportInput {
  track: Track;
  company: string;
  role: string;
  yoeBucket: YoeBucket;
  csvText: string;
  /** preview: write nothing. create: new packet (refuses if one exists). add: into the existing packet. */
  intent: "preview" | "create" | "add";
}

export interface CsvImportSummary {
  existing: {
    id: string;
    slug: string;
    status: "DRAFT" | "PUBLISHED";
    track: Track;
    extraTracks: Track[];
    yoeBucket: YoeBucket;
    questionCount: number;
  } | null;
  rounds: { name: string; count: number }[];
  stats: CsvBuild["stats"];
  warnings: string[];
  dropped: CsvBuild["dropped"];
}

export type CsvImportResult =
  | { status: "invalid"; errors: string[] }
  | ({ status: "preview" | "exists" } & CsvImportSummary)
  | { status: "done"; packetId: string; slug: string; created: boolean; added: number; company: string; role: string };

/**
 * Build a packet from CSV rounds + questions — no LLM, no sheet/web pull.
 * An existing packet is never written to unless the caller says intent "add".
 */
export async function importCsv(input: CsvImportInput, userId: string): Promise<CsvImportResult> {
  const existingPacket = await findExactPacket(input);

  let existing: CsvExisting | undefined;
  let questionCount = 0;
  if (existingPacket) {
    const [active, suppressed] = await Promise.all([
      db.question.findMany({
        where: { packetId: existingPacket.id, status: "ACTIVE" },
        select: { normalizedText: true },
      }),
      db.suppressedQuestion.findMany({
        where: { packetId: existingPacket.id },
        select: { normalizedText: true },
      }),
    ]);
    questionCount = active.length;
    existing = {
      active: active.map((q) => q.normalizedText),
      suppressed: suppressed.map((q) => q.normalizedText),
    };
  }

  const build = buildCsvRounds(parseCsv(input.csvText), existing);
  if (build.errors.length) return { status: "invalid", errors: build.errors };

  const summary: CsvImportSummary = {
    existing: existingPacket
      ? {
          id: existingPacket.id,
          slug: existingPacket.slug,
          status: existingPacket.status,
          track: existingPacket.track,
          extraTracks: existingPacket.extraTracks,
          yoeBucket: existingPacket.yoeBucket,
          questionCount,
        }
      : null,
    rounds: build.rounds.map((r) => ({ name: r.name, count: r.questions.length })),
    stats: build.stats,
    warnings: build.warnings,
    dropped: build.dropped,
  };

  if (input.intent === "preview") return { status: "preview", ...summary };
  // Creating while a packet exists: tell the admin instead of touching it.
  if (input.intent === "create" && existingPacket) return { status: "exists", ...summary };
  if (input.intent === "add" && !existingPacket) {
    return { status: "invalid", errors: ["That packet no longer exists. Check the CSV again."] };
  }
  if (!build.stats.questions) {
    return {
      status: "invalid",
      errors: ["Nothing to import: every question in the CSV is already in the packet."],
    };
  }

  let packet = existingPacket;
  let created = false;
  if (!packet) {
    const res = await findOrCreatePacket(
      {
        track: input.track,
        company: input.company,
        role: input.role,
        yoeBucket: input.yoeBucket,
        sourceMode: "SHEET_ONLY",
      },
      userId,
    );
    packet = res.packet;
    created = res.created;
  }
  const target = packet;
  await db.$transaction(
    async (tx) => {
      await persistRounds(tx, target.id, build.rounds, created ? "INITIAL" : "APPEND");
      await tx.packet.update({ where: { id: target.id }, data: { lastGeneratedAt: new Date() } });
    },
    { timeout: 20000 },
  );

  return {
    status: "done",
    packetId: target.id,
    slug: target.slug,
    created,
    added: build.stats.questions,
    company: target.company,
    role: target.role,
  };
}
