import { describe, it, expect } from "vitest";
import { fromCvss, adjustSeverity, scoreAdvisory } from "../severity.js";

describe("fromCvss boundaries", () => {
  it.each([
    [0.0, "info"],
    [0.1, "low"],
    [3.9, "low"],
    [4.0, "medium"],
    [6.9, "medium"],
    [7.0, "high"],
    [8.9, "high"],
    [9.0, "critical"],
    [10.0, "critical"],
  ] as const)("score %s -> %s", (score, expected) => {
    expect(fromCvss(score)).toBe(expected);
  });

  it("treats unknown scores as medium", () => {
    expect(fromCvss(undefined)).toBe("medium");
    expect(fromCvss(Number.NaN)).toBe("medium");
  });
});

describe("Sprint 2 hooks", () => {
  it("adjustSeverity is a no-op for now", () => {
    expect(adjustSeverity("high", { devOnly: true })).toBe("high");
  });

  it("scoreAdvisory combines CVSS mapping and context", () => {
    expect(scoreAdvisory(9.8)).toBe("critical");
    expect(scoreAdvisory(5.0, { devOnly: false })).toBe("medium");
  });
});