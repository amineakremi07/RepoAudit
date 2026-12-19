import { describe, it, expect } from "vitest";
import type { Finding } from "@repoaudit/shared-types";
import { fromCvss, adjustSeverity, scoreAdvisory } from "../severity.js";
import { fromSemgrep } from "../../sast/severity.js";
import { countBySeverity } from "../../core/severity.js";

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

describe("alignment with SAST scale", () => {
  const scale = ["critical", "high", "medium", "low", "info"];

  it("both engines only produce values of the shared scale", () => {
    for (const lvl of ["ERROR", "WARNING", "INFO", "nope", undefined]) {
      expect(scale).toContain(fromSemgrep(lvl));
    }
    for (const score of [0, 0.1, 3.9, 4, 6.9, 7, 8.9, 9, 10, undefined]) {
      expect(scale).toContain(fromCvss(score));
    }
  });

  it("same impact gives the same label: ERROR = high", () => {
    expect(fromSemgrep("ERROR")).toBe(fromCvss(7.0));
    expect(fromSemgrep("ERROR")).toBe(fromCvss(8.9));
  });

  it("same impact gives the same label: WARNING = medium", () => {
    expect(fromSemgrep("WARNING")).toBe(fromCvss(4.0));
    expect(fromSemgrep("WARNING")).toBe(fromCvss(6.9));
  });

  it("same impact gives the same label: INFO = low", () => {
    expect(fromSemgrep("INFO")).toBe(fromCvss(0.1));
    expect(fromSemgrep("INFO")).toBe(fromCvss(3.9));
  });

  // KNOWN DIFFERENCES, to discuss with Member 1. Update these tests once a common rule is agreed.
  it("documents gap 1: SAST never returns critical, supply chain does", () => {
    expect(["ERROR", "WARNING", "INFO", "x", undefined].map(fromSemgrep)).not.toContain("critical");
    expect(fromCvss(9.0)).toBe("critical");
  });

  it("documents gap 2: unknown input is info in SAST but medium in supply chain", () => {
    expect(fromSemgrep(undefined)).toBe("info");
    expect(fromCvss(undefined)).toBe("medium");
  });

  it("core countBySeverity aggregates findings from both engines", () => {
    const findings = [
      { severity: fromSemgrep("ERROR") },
      { severity: fromCvss(7.5) },
      { severity: fromCvss(9.8) },
    ] as unknown as Finding[];
    expect(countBySeverity(findings)).toEqual({ high: 2, critical: 1 });
  });
});