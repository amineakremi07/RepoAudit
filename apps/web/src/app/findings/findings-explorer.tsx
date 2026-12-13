"use client";

import { useMemo, useState } from "react";
import {
  SEVERITIES,
  SEVERITY_WEIGHT,
  type AnalyzerKind,
  type Finding,
  type FindingCategory,
  type Severity,
} from "@repoaudit/shared-types";
import { EmptyState, Panel, SeverityBadge } from "@/components/ui";

const CATEGORY_LABELS: Record<FindingCategory, string> = {
  code_vulnerability: "Code vulnerability",
  logic_flaw: "Logic flaw",
  secret_exposure: "Secret exposure",
  vulnerable_dependency: "Vulnerable dependency",
  outdated_dependency: "Outdated dependency",
  suspicious_package: "Suspicious package",
};

type FindingGroup = {
  key: string;
  primary: Finding;
  items: Finding[];
};

export function FindingsExplorer({ findings }: { findings: Finding[] }) {
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [analyzerFilter, setAnalyzerFilter] = useState<AnalyzerKind | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<FindingCategory | "all">("all");
  const [query, setQuery] = useState("");
  const [groupByFingerprint, setGroupByFingerprint] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return findings
      .filter((f) => (severityFilter === "all" ? true : f.severity === severityFilter))
      .filter((f) => (analyzerFilter === "all" ? true : f.analyzer === analyzerFilter))
      .filter((f) => (categoryFilter === "all" ? true : f.category === categoryFilter))
      .filter((f) => {
        if (!q) return true;
        const haystack = [
          f.title,
          f.ruleId,
          f.tool,
          f.location?.path,
          f.dependency?.name,
          ...f.cwe,
          ...f.advisoryIds,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]);
  }, [findings, severityFilter, analyzerFilter, categoryFilter, query]);

  const groups = useMemo<FindingGroup[]>(() => {
    if (!groupByFingerprint) {
      return filtered.map((item) => ({ key: item.id, primary: item, items: [item] }));
    }
    const map = new Map<string, FindingGroup>();
    for (const item of filtered) {
      const existing = map.get(item.fingerprint);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.fingerprint, { key: item.fingerprint, primary: item, items: [item] });
      }
    }
    return [...map.values()];
  }, [filtered, groupByFingerprint]);

  return (
    <div className="space-y-4">
      <Panel className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label htmlFor="finding-search" className="mb-1 block text-xs text-zinc-400">
            Search rule, file, package, CWE/CVE
          </label>
          <input
            id="finding-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. CWE-89, lodash, auth.ts"
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="severity-filter" className="mb-1 block text-xs text-zinc-400">
            Severity
          </label>
          <select
            id="severity-filter"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as Severity | "all")}
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
          >
            <option value="all">All severities</option>
            {SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                {sev.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="analyzer-filter" className="mb-1 block text-xs text-zinc-400">
            Analyzer
          </label>
          <select
            id="analyzer-filter"
            value={analyzerFilter}
            onChange={(e) => setAnalyzerFilter(e.target.value as AnalyzerKind | "all")}
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
          >
            <option value="all">All analyzers</option>
            <option value="sast">SAST</option>
            <option value="supply_chain">Supply chain</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="category-filter" className="mb-1 block text-xs text-zinc-400">
            Category
          </label>
          <select
            id="category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FindingCategory | "all")}
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
          >
            <option value="all">All categories</option>
            {(Object.keys(CATEGORY_LABELS) as FindingCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end sm:col-span-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={groupByFingerprint}
              onChange={(e) => setGroupByFingerprint(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-950"
            />
            Group duplicates
          </label>
        </div>
      </Panel>

      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span>
          Showing <strong className="text-zinc-300">{groups.length}</strong>{" "}
          {groupByFingerprint ? "unique finding(s)" : "occurrence(s)"} ({filtered.length} total)
        </span>
      </div>

      {groups.length === 0 ? (
        <EmptyState title="No matching findings">
          Adjust your filters or run a new scan to inspect security findings.
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {groups.map(({ key, primary, items }) => (
            <Panel key={key} className="space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={primary.severity} />
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                    {primary.analyzer} · {primary.tool}
                  </span>
                  <span className="text-xs text-zinc-400">{CATEGORY_LABELS[primary.category]}</span>
                  {items.length > 1 && (
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                      {items.length} occurrences
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-zinc-500">{primary.ruleId}</span>
              </div>

              <h3 className="text-sm font-medium text-zinc-100">{primary.title}</h3>
              <p className="text-sm text-zinc-400">{primary.description}</p>

              {primary.dependency && (
                <div className="rounded border border-zinc-800 bg-zinc-950/70 px-3 py-2 font-mono text-xs text-zinc-300">
                  <span>
                    {primary.dependency.ecosystem}: <strong>{primary.dependency.name}</strong>@
                    {primary.dependency.version}
                  </span>
                  <span className="text-zinc-500"> in {primary.dependency.manifestPath}</span>
                  {primary.dependency.fixedVersions.length > 0 && (
                    <span className="ml-2 text-emerald-400">
                      → fix: {primary.dependency.fixedVersions.join(", ")}
                    </span>
                  )}
                </div>
              )}

              <div className="space-y-1">
                {items.map((occ) =>
                  occ.location ? (
                    <div key={occ.id} className="font-mono text-xs text-zinc-400">
                      📄 {occ.location.path}
                      {occ.location.startLine ? `:${occ.location.startLine}` : ""}
                      {occ.location.endLine && occ.location.endLine !== occ.location.startLine
                        ? `-${occ.location.endLine}`
                        : ""}
                    </div>
                  ) : null,
                )}
              </div>

              {(primary.cwe.length > 0 || primary.advisoryIds.length > 0 || primary.references.length > 0) && (
                <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-zinc-500">
                  {primary.cwe.map((id) => (
                    <span key={id} className="rounded border border-zinc-800 px-1.5 py-0.5">
                      {id}
                    </span>
                  ))}
                  {primary.advisoryIds.map((id) => (
                    <span key={id} className="rounded border border-zinc-800 px-1.5 py-0.5 text-zinc-300">
                      {id}
                    </span>
                  ))}
                  {primary.references.slice(0, 2).map((ref) => (
                    <a
                      key={ref}
                      href={ref}
                      target="_blank"
                      rel="noreferrer"
                      className="underline hover:text-zinc-300"
                    >
                      advisory ↗
                    </a>
                  ))}
                </div>
              )}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}