import { z } from "zod";
import { apiError, guardAdmin, json } from "@/lib/api";
import { importCsv } from "@/lib/generation/create";
import { CSV_MAX_BYTES } from "@/lib/csv-import";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";

const Fields = z.object({
  track: z.enum(["ACADEMY", "DEVOPS", "AIML", "DSML"]),
  company: z.string().trim().min(2).max(120),
  role: z.string().trim().min(2).max(120),
  yoeBucket: z.enum(["LT2", "B2_5", "GT5"]),
  intent: z.enum(["preview", "create", "add"]),
});

/**
 * Build a packet from a CSV (column A = Round, column B = Question). No LLM, no
 * sheet/web pull. `intent=preview` writes nothing; an existing packet is only
 * written to on `intent=add`.
 */
export async function POST(req: Request) {
  const guard = await guardAdmin();
  if (guard.error) return guard.error;

  const form = await req.formData().catch(() => null);
  if (!form) return apiError("Send the CSV as multipart form data.");

  const parsed = Fields.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return apiError(parsed.error.issues[0]?.message ?? "Invalid input");

  const file = form.get("file");
  if (!(file instanceof File)) return apiError("Choose a CSV file.");
  if (file.size === 0) return apiError("That file is empty.");
  if (file.size > CSV_MAX_BYTES) return apiError("That file is over 1 MB. Split it or trim it.");

  try {
    const result = await importCsv({ ...parsed.data, csvText: await file.text() }, guard.user.id);

    if (result.status === "done") {
      await logActivity({
        actorEmail: guard.user.email,
        action: result.created ? "PACKET_CREATED" : "QUESTION_ADDED",
        packet: {
          id: result.packetId,
          company: result.company,
          role: result.role,
          slug: result.slug,
        },
        detail: result.created
          ? `CSV import: ${result.added} questions`
          : `CSV import: +${result.added} questions`,
      });
    }
    return json(result, result.status === "invalid" ? 400 : 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return apiError(`Could not import the CSV: ${message}`, 500);
  }
}
