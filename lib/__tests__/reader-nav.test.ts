import { describe, expect, it } from "vitest";
import { neighbors, orderedViews, positionLabel } from "@/lib/reader-nav";

describe("orderedViews", () => {
  it("walks Prep Kit, Add-Ons, then rounds", () => {
    expect(orderedViews({ hasPrep: true, hasAddOns: true, roundCount: 2 })).toEqual(["prep", "addons", 0, 1]);
  });
  it("leaves out the kit and add-ons when the packet has none", () => {
    expect(orderedViews({ hasPrep: false, hasAddOns: false, roundCount: 3 })).toEqual([0, 1, 2]);
    expect(orderedViews({ hasPrep: true, hasAddOns: false, roundCount: 1 })).toEqual(["prep", 0]);
  });
  it("can be empty", () => {
    expect(orderedViews({ hasPrep: false, hasAddOns: false, roundCount: 0 })).toEqual([]);
  });
});

describe("neighbors", () => {
  const order = orderedViews({ hasPrep: true, hasAddOns: false, roundCount: 2 }); // prep, 0, 1
  it("has no previous at the start and no next at the end", () => {
    expect(neighbors(order, "prep")).toEqual({ prev: null, next: 0 });
    expect(neighbors(order, 1)).toEqual({ prev: 0, next: null });
  });
  it("finds both neighbours in the middle", () => {
    expect(neighbors(order, 0)).toEqual({ prev: "prep", next: 1 });
  });
  it("is empty for an unresolved or unknown view", () => {
    expect(neighbors(order, null)).toEqual({ prev: null, next: null });
    expect(neighbors(order, "addons")).toEqual({ prev: null, next: null });
  });
});

describe("positionLabel", () => {
  it("labels rounds, kit and add-ons", () => {
    expect(positionLabel(1, 3)).toBe("Round 2 of 3");
    expect(positionLabel("prep", 3)).toBe("Start here");
    expect(positionLabel("prep", 3, true)).toBe("Prep Kit");
    expect(positionLabel("addons", 3)).toBe("Extras");
  });
});
