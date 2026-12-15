import { describe, expect, it } from "vitest";
import { buildCsvRounds, csvRoundName, parseCsv } from "@/lib/csv-import";
import { normalizeQuestion } from "@/lib/normalize";

describe("parseCsv", () => {
  it("splits simple rows (CRLF and LF)", () => {
    expect(parseCsv("a,b\r\nc,d\n")).toEqual([["a", "b"], ["c", "d"]]);
  });
  it("keeps commas, quotes and newlines inside quoted fields", () => {
    const csv = 'R1,"Explain acks=0, acks=1, and acks=all."\nR1,"He said ""hi"""\nR2,"line one\nline two"';
    expect(parseCsv(csv)).toEqual([
      ["R1", "Explain acks=0, acks=1, and acks=all."],
      ["R1", 'He said "hi"'],
      ["R2", "line one\nline two"],
    ]);
  });
  it("strips a BOM and handles a missing final newline", () => {
    expect(parseCsv("﻿Round,Question\nR1,Q")).toEqual([["Round", "Question"], ["R1", "Q"]]);
  });
  it("handles an empty trailing cell", () => {
    expect(parseCsv("R1,Q,\n")).toEqual([["R1", "Q", ""]]);
  });
});

describe("csvRoundName", () => {
  it("normalises numbered rounds", () => {
    expect(csvRoundName("R1")).toBe("Round 1");
    expect(csvRoundName("round 2")).toBe("Round 2");
    expect(csvRoundName(" Round-3 ")).toBe("Round 3");
  });
  it("uses the canonical special-round names", () => {
    expect(csvRoundName("OA")).toBe("Online Assessment");
    expect(csvRoundName("HM round")).toBe("Hiring Manager");
    expect(csvRoundName("hr")).toBe("HR / Behavioural");
  });
  it("keeps other names as written", () => {
    expect(csvRoundName("System Design")).toBe("System Design");
  });
});

describe("buildCsvRounds", () => {
  const sample = parseCsv(
    [
      "Round,Question",
      "R1,Introduce yourself and explain your recent project technically.",
      "R1,You led the migration of 16 microservices to JDK 17. Explain more about it.",
      '"R1","Explain acks=0, acks=1, and acks=all."',
      "R2,Design a rate limiter.",
    ].join("\n"),
  );

  it("builds rounds from the screenshot-style sample, skipping the header", () => {
    const b = buildCsvRounds(sample);
    expect(b.errors).toEqual([]);
    expect(b.rounds.map((r) => [r.name, r.questions.length])).toEqual([
      ["Round 1", 3],
      ["Round 2", 1],
    ]);
    expect(b.stats.questions).toBe(4);
    expect(b.rounds[0].questions[2].text).toBe("Explain acks=0, acks=1, and acks=all.");
    expect(b.rounds[0].questions.every((q) => q.source === "MANUAL")).toBe(true);
  });

  it("works without a header row and ignores blank rows", () => {
    const b = buildCsvRounds(parseCsv("R1,Q one here\n,\n\nR1,Q two here"));
    expect(b.errors).toEqual([]);
    expect(b.stats.questions).toBe(2);
  });

  it("combines spellings of the same special round and orders OA first, HR last", () => {
    const b = buildCsvRounds(
      parseCsv("HR,Tell me about a conflict\nR1,Explain indexing in databases\nOA,Solve two sum\nBehavioural,Why this company"),
    );
    expect(b.rounds.map((r) => r.name)).toEqual(["Online Assessment", "Round 1", "HR / Behavioural"]);
    expect(b.rounds[2].questions).toHaveLength(2);
  });

  it("drops duplicates within the file", () => {
    const b = buildCsvRounds(parseCsv("R1,What is a Kafka topic?\nR2,what is a kafka topic?\nR1,Explain partitions"));
    expect(b.stats.duplicatesInFile).toBe(1);
    expect(b.stats.questions).toBe(2);
  });

  it("extracts problem links and strips them from the text", () => {
    const b = buildCsvRounds(
      parseCsv("R1,Find the top K elements. Problem link: https://leetcode.com/problems/top-k-frequent-elements/"),
    );
    const q = b.rounds[0].questions[0];
    expect(q.text).toBe("Find the top K elements.");
    expect(q.problemLink).toBe("https://leetcode.com/problems/top-k-frequent-elements/");
    expect(q.problemLinkSource).toBe("LEETCODE");
  });

  it("rejects a question with no round, with its row number", () => {
    const b = buildCsvRounds(parseCsv("Round,Question\nR1,Fine question here\n,Orphan question here"));
    expect(b.errors).toEqual(["Row 3: the question has no round in column A."]);
  });

  it("rejects over-long questions", () => {
    const b = buildCsvRounds(parseCsv(`R1,${"x".repeat(2001)}`));
    expect(b.errors[0]).toMatch(/Row 1: .*2000 characters/);
  });

  it("errors on an empty file", () => {
    expect(buildCsvRounds(parseCsv("")).errors).toHaveLength(1);
    expect(buildCsvRounds(parseCsv("Round,Question\n")).errors).toHaveLength(1);
  });

  it("warns (but keeps everything) past 50 questions in a round", () => {
    const word = (i: number) => String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26));
    const lines = Array.from({ length: 52 }, (_, i) => `R1,Explain concept ${word(i)}zq and its tradeoffs`);
    const b = buildCsvRounds(parseCsv(lines.join("\n")));
    expect(b.rounds[0].questions).toHaveLength(52);
    expect(b.warnings.join(" ")).toMatch(/Round 1 has 52 questions/);
  });

  it("skips questions already in the packet or previously deleted", () => {
    const existing = {
      active: [normalizeQuestion("What is a Kafka topic?")],
      suppressed: [normalizeQuestion("Explain consumer groups")],
    };
    const b = buildCsvRounds(
      parseCsv("R1,What is a Kafka topic?\nR1,Explain consumer groups\nR1,Explain idempotent producers"),
      existing,
    );
    expect(b.stats.alreadyInPacket).toBe(2);
    expect(b.dropped.map((d) => [d.row, d.reason])).toEqual([[1, "already in packet"], [2, "already in packet"]]);
    expect(b.rounds[0].questions.map((q) => q.text)).toEqual(["Explain idempotent producers"]);
  });
});
