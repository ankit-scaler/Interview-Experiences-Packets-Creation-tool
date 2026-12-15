/**
 * CSV → packet rounds. Pure (no DB, no LLM): column A = Round, column B = Question.
 * Rounds are named and combined with the same rules as the sheet pipeline
 * (lib/rounds.ts), so a CSV packet looks like any other.
 */
import type { DraftQuestion, DraftRound } from "@/lib/generation/types";
import { extractProblemLink, roundKey } from "@/lib/match";
import { normalizeQuestion, questionSimilarity } from "@/lib/normalize";
import { canonicalRoundName, draftRank, kindKey } from "@/lib/rounds";

export const CSV_MAX_BYTES = 1_000_000;
export const CSV_MAX_ROWS = 2000;
export const CSV_MAX_QUESTION_CHARS = 2000;
/** Convention: a round holds up to 50 questions (sheet pipeline). Only warned about here. */
const ROUND_SOFT_LIMIT = 50;
/** Same threshold MERGE uses to call two questions the same. */
const SAME_QUESTION = 0.85;

/** RFC-4180 parser: quoted fields, "" escapes, commas / newlines inside quotes, BOM, CRLF. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"' && field === "") {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** "R1" / "Round 1" → "Round 1"; OA / HM / HR spellings → their canonical names. */
export function csvRoundName(raw: string): string {
  const s = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  const m = s.match(/^r(?:ound)?\s*[-.:]?\s*(\d+)$/i);
  return m ? `Round ${Number(m[1])}` : canonicalRoundName(s);
}

export interface CsvExisting {
  /** normalizedText of the packet's ACTIVE questions. */
  active: string[];
  /** normalizedText of questions the admin deleted (never re-added). */
  suppressed: string[];
}

export interface CsvBuild {
  /** Rounds with at least one question left, in packet order. */
  rounds: DraftRound[];
  /** Blocking problems — nothing may be imported while any exist. */
  errors: string[];
  warnings: string[];
  stats: {
    questions: number;
    /** Same question appearing again in the file. */
    duplicatesInFile: number;
    /** Already in the packet (or deleted from it) — only when `existing` is given. */
    alreadyInPacket: number;
  };
  /** Up to 20 skipped questions (with row + reason) so the admin can see what was dropped. */
  dropped: { row: number; text: string; reason: "duplicate in file" | "already in packet" }[];
}

export function buildCsvRounds(rows: string[][], existing?: CsvExisting): CsvBuild {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = { questions: 0, duplicatesInFile: 0, alreadyInPacket: 0 };
  const dropped: CsvBuild["dropped"] = [];

  // Spreadsheet-style row numbers, kept through blank-row removal.
  let data = rows.map((cells, i) => ({ n: i + 1, a: (cells[0] ?? "").trim(), b: (cells[1] ?? "").trim() }));
  data = data.filter((r) => r.a || r.b);
  if (data[0] && /^round$/i.test(data[0].a) && /^questions?$/i.test(data[0].b)) data = data.slice(1);

  if (!data.length) {
    errors.push("The CSV has no rows. Column A should be the round and column B the question.");
    return { rounds: [], errors, warnings, stats, dropped: [] };
  }
  if (data.length > CSV_MAX_ROWS) {
    errors.push(`The CSV has ${data.length} rows; the limit is ${CSV_MAX_ROWS}.`);
    return { rounds: [], errors, warnings, stats, dropped: [] };
  }

  const groups = new Map<string, DraftRound>();
  const seen = new Set<string>();
  const blockList = existing ? [...existing.active, ...existing.suppressed] : [];
  let skippedNoQuestion = 0;

  for (const r of data) {
    if (!r.b) {
      skippedNoQuestion++;
      continue;
    }
    if (!r.a) {
      if (errors.length < 10) errors.push(`Row ${r.n}: the question has no round in column A.`);
      continue;
    }
    if (r.b.length > CSV_MAX_QUESTION_CHARS) {
      if (errors.length < 10) errors.push(`Row ${r.n}: the question is over ${CSV_MAX_QUESTION_CHARS} characters.`);
      continue;
    }

    // Same cleaning as the sheet pipeline: drop an inline "Problem link: url" from the text.
    const link = extractProblemLink(r.b);
    const text = r.b.replace(/\s*problem link\s*:?\s*https?:\/\/\S+\s*/i, " ").trim();
    const normalizedText = normalizeQuestion(text);
    if (!normalizedText) continue;

    if (seen.has(normalizedText)) {
      stats.duplicatesInFile++;
      if (dropped.length < 20) dropped.push({ row: r.n, text, reason: "duplicate in file" });
      continue;
    }
    seen.add(normalizedText);
    if (blockList.some((o) => questionSimilarity(normalizedText, o) >= SAME_QUESTION)) {
      stats.alreadyInPacket++;
      if (dropped.length < 20) dropped.push({ row: r.n, text, reason: "already in packet" });
      continue;
    }

    const name = csvRoundName(r.a);
    const key = roundKey(name);
    const gk = kindKey({ key, name });
    const round = groups.get(gk) ?? { key, name, questions: [] as DraftQuestion[] };
    round.questions.push({
      text,
      originalText: r.b,
      source: "MANUAL",
      problemLink: link,
      problemLinkSource: link ? (/leetcode/i.test(link) ? "LEETCODE" : "GFG") : null,
      normalizedText,
      sheetRef: null,
      occurrences: 1,
      latestTs: null,
    });
    groups.set(gk, round);
  }

  if (skippedNoQuestion) {
    warnings.push(`${skippedNoQuestion} row${skippedNoQuestion === 1 ? " has" : "s have"} a round but no question and ${skippedNoQuestion === 1 ? "was" : "were"} skipped.`);
  }

  const rounds = [...groups.values()]
    .filter((r) => r.questions.length)
    .sort((a, b) => draftRank(a) - draftRank(b));
  for (const r of rounds) {
    stats.questions += r.questions.length;
    if (r.questions.length > ROUND_SOFT_LIMIT) {
      warnings.push(`${r.name} has ${r.questions.length} questions (packets usually hold up to ${ROUND_SOFT_LIMIT} per round). All are kept.`);
    }
  }
  return { rounds, errors, warnings, stats, dropped };
}
