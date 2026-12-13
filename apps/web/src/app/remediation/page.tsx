import Link from "next/link";
import { ApiError, EmptyState, PageHeader, Panel, SeverityBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { PatchReviewCard } from "./patch-review-card";

export const dynamic = "force-dynamic";

export default async function RemediationPage({
  searchParams,
}: {
  searchParams: Promise<{ scanId?: string }>;
}) {
  const { scanId } = await searchParams;
  const scansRes = await api.listScans();

  if (!scansRes.ok) {
    return (
      <>
        <PageHeader
          title="AI Remediation"
          subtitle="AI-generated risk summaries and patch suggestions, for human review."
        />
        <ApiError error={scansRes.error} />
      </>
    );
  }

  const scans = scansRes.data.items;
  const selectedScan =
    (scanId ? scans.find((s) => s.id === scanId) : undefined) ??
    scans.find((s) => s.status === "completed") ??
    scans[0];

  const reportRes = selectedScan ? await api.getRiskReport(selectedScan.id) : null;

  return (
    <>
      <PageHeader
        title="AI Remediation"
        subtitle="AI-generated risk summaries and patch suggestions, for human review."
      />

      <div className="space-y-6">
        <Panel className="text-sm text-zinc-400">
          Patches are <strong className="text-zinc-200">suggestions only</strong>. RepoAudit never applies or
          commits AI-generated code automatically. Each patch must be reviewed and tested by a maintainer.
        </Panel>

        {!selectedScan ? (
          <EmptyState title="No scans available yet">
            Register a repository in{" "}
            <Link href="/repositories" className="underline hover:text-zinc-300">
              Repositories
            </Link>{" "}
            to generate an AI risk report after scanning.
          </EmptyState>
        ) : !reportRes || !reportRes.ok ? (
          reportRes?.status === 404 ? (
            <EmptyState title="No report for this scan yet">
              Reports are produced by <code className="font-mono">services/ai-advisor</code> after a scan
              completes (<code className="font-mono">GET /scans/:id/report</code>).
            </EmptyState>
          ) : (
            <ApiError error={reportRes?.error ?? "Unable to load report"} />
          )
        ) : (
          <div className="space-y-6">
            <Panel className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <SeverityBadge severity={reportRes.data.overallRisk} />
                  <h2 className="text-base font-medium text-zinc-100">
                    Executive Summary — <span className="font-mono">{selectedScan.repoFullName}</span>
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-zinc-500">
                  {reportRes.data.generatedBy.provider}/{reportRes.data.generatedBy.model} ·{" "}
                  {new Date(reportRes.data.generatedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-zinc-300">{reportRes.data.executiveSummary}</p>
            </Panel>

            {reportRes.data.keyRisks.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-medium text-zinc-300">Key Risks</h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {reportRes.data.keyRisks.map((risk, idx) => (
                    <Panel key={idx} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-100">{risk.title}</span>
                        <SeverityBadge severity={risk.severity} />
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-400">{risk.explanation}</p>
                      <p className="font-mono text-[11px] text-zinc-500">
                        {risk.findingIds.length} linked finding(s)
                      </p>
                    </Panel>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h2 className="text-sm font-medium text-zinc-300">
                Patch Suggestions ({reportRes.data.patches.length})
              </h2>
              {reportRes.data.patches.length === 0 ? (
                <EmptyState title="No automated patches proposed">
                  Review the findings directly in{" "}
                  <Link href={`/findings?scanId=${selectedScan.id}`} className="underline hover:text-zinc-300">
                    Findings
                  </Link>
                  .
                </EmptyState>
              ) : (
                <div className="space-y-4">
                  {reportRes.data.patches.map((patch, idx) => (
                    <PatchReviewCard
                      key={patch.id ?? idx}
                      scanId={selectedScan.id}
                      index={idx}
                      patch={patch}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}