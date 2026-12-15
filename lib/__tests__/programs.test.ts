import { describe, expect, it } from "vitest";
import { isExactMatch, packetTracks, planRename, programMatches, trackWatermark } from "@/lib/programs";
import { tracksLabel } from "@/lib/labels";
import type { ProgramPacket } from "@/lib/programs";

const pk = (over: Partial<ProgramPacket> & { id?: string } = {}) => ({
  id: "p1",
  track: "DSML" as const,
  extraTracks: [] as ProgramPacket["extraTracks"],
  companyNorm: "amazon",
  roleNorm: "ai engineer",
  yoeBucket: "B2_5" as const,
  ...over,
});
const req = { track: "AIML" as const, companyNorm: "amazon", roleNorm: "ai engineer", yoeBucket: "B2_5" as const };

describe("programMatches", () => {
  it("offers same company + role under another program", () => {
    expect(programMatches([pk()], req).map((p) => p.id)).toEqual(["p1"]);
  });
  it("ignores YOE", () => {
    expect(programMatches([pk({ yoeBucket: "GT5" })], req)).toHaveLength(1);
  });
  it("lists every match", () => {
    expect(programMatches([pk(), pk({ id: "p2", yoeBucket: "LT2" })], req)).toHaveLength(2);
  });
  it("skips other companies and roles", () => {
    expect(programMatches([pk({ companyNorm: "google" }), pk({ roleNorm: "sde" })], req)).toEqual([]);
  });
  it("skips a packet that already has the program at another YOE", () => {
    expect(programMatches([pk({ extraTracks: ["AIML"], yoeBucket: "GT5" })], req)).toEqual([]);
  });
  it("returns nothing when an exact match exists (it's reused as before)", () => {
    expect(programMatches([pk(), pk({ id: "p2", track: "AIML" })], req)).toEqual([]);
    expect(programMatches([pk({ extraTracks: ["AIML"] })], req)).toEqual([]);
  });
});

describe("isExactMatch", () => {
  it("counts a blended program as exact", () => {
    expect(isExactMatch(pk({ extraTracks: ["AIML"] }), req)).toBe(true);
  });
  it("needs the same YOE", () => {
    expect(isExactMatch(pk({ track: "AIML", yoeBucket: "LT2" }), req)).toBe(false);
  });
});

describe("packetTracks / tracksLabel", () => {
  it("puts the primary first and drops duplicates", () => {
    expect(packetTracks({ track: "DSML", extraTracks: ["DSML", "AIML"] })).toEqual(["DSML", "AIML"]);
    expect(tracksLabel("DSML", ["AIML"])).toBe("DS / ML + AI / ML");
    expect(tracksLabel("DSML")).toBe("DS / ML");
  });
});

describe("trackWatermark", () => {
  const packet = {
    track: "DSML" as const,
    lastSheetRowDate: new Date(1000),
    extraWatermarks: { AIML: 500 },
  };
  it("primary uses lastSheetRowDate", () => {
    expect(trackWatermark("DSML", packet)).toBe(1000);
  });
  it("blended program uses its own watermark", () => {
    expect(trackWatermark("AIML", packet)).toBe(500);
  });
  it("newly blended program starts at 0 so its existing rows are pulled", () => {
    expect(trackWatermark("DEVOPS", packet)).toBe(0);
    expect(trackWatermark("AIML", { ...packet, extraWatermarks: {} })).toBe(0);
  });
});

describe("planRename", () => {
  const current = { companyNorm: "amazon", roleNorm: "ai engineer" };
  it("computes the new norms", () => {
    expect(planRename(current, { company: "Flipkart Pvt Ltd", role: "SDE 2" })).toEqual({
      companyNorm: "flipkart",
      roleNorm: "sde 2",
      normsChanged: true,
    });
  });
  it("a casing / spacing / suffix fix is not a real change", () => {
    expect(planRename(current, { company: "Amazon Inc", role: "  AI   Engineer " }).normsChanged).toBe(false);
  });
  it("changing only the role counts", () => {
    expect(planRename(current, { company: "Amazon", role: "ML Engineer" }).normsChanged).toBe(true);
  });
});
