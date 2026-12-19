import type { Severity } from "@repoaudit/shared-types";

/**
 * Supply-chain severity scoring rules (owner: Supply Chain & Package Security).
 * Maps advisory data onto the RepoAudit scale so the dashboard and AI advisor see one
 * consistent model.
 */

/** CVSS v3/v4 base score -> severity (FIRST qualitative scale). */
export function fromCvss(score: number | undefined): Severity {
  if (score === undefined || Number.isNaN(score)) return "medium"; // unknown advisories are not "info"
  if (score >= 9.0) return "critical";
  if (score >= 7.0) return "high";
  if (score >= 4.0) return "medium";
  if (score > 0) return "low";
  return "info";
}

/** Context about a dependency, used by Sprint 2 modifiers (e.g. dev-only downgrade). */
export interface SeverityContext {
  devOnly?: boolean;
}

/**
 * Extension hook for contextual risk adjustments.
 * Sprint 1: no-op (returns the base severity unchanged).
 * Sprint 2 TODO: dev-only dependency -> downgrade one level.
 */
export function adjustSeverity(base: Severity, _context: SeverityContext = {}): Severity {
  return base;
}

/** CVSS score + context -> final severity. */
export function scoreAdvisory(score: number | undefined, context: SeverityContext = {}): Severity {
  return adjustSeverity(fromCvss(score), context);
}
