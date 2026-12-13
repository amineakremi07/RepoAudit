import Link from "next/link";
import { ApiError, EmptyState, PageHeader, Panel, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { FindingsExplorer } from "./findings-explorer";

export const dynamic = "force-dynamic";

export default async function FindingsPage({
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
          title="Findings"
          subtitle="Normalized SAST and supply-chain findings, deduplicated by fingerprint."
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

  if (!selectedScan) {
    return (
      <>
        <PageHeader
          title="Findings"
          subtitle="Normalized SAST and supply-chain findings, deduplicated by fingerprint."
        />
        <EmptyState title="No scans available yet">
          Register a repository in{" "}
          <Link href="/repositories" className="underline hover:text-zinc-300">
            Repositories
          </Link>{" "}
          and trigger a scan first.
        </EmptyState>
      </>
    );
  }

  const findingsRes = await api.listFindings(selectedScan.id);

  return (
    <>
      <PageHeader
        title="Findings"
        subtitle="Normalized SAST and supply-chain findings, deduplicated by fingerprint."
      />

      <div className="space-y-6">
        <Panel className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <span className="text-zinc-400">Active scan:</span>
            <span className="font-mono text-zinc-100">{selectedScan.repoFullName}</span>
            <StatusPill status={selectedScan.status} />
          </div>
          {scans.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-zinc-500">Switch scan:</span>
              {scans.slice(0, 5).map((s) => (
                <Link
                  key={s.id}
                  href={`/findings?scanId=${s.id}`}
                  className={`rounded border px-2 py-1 font-mono ${
                    s.id === selectedScan.id
                      ? "border-zinc-500 bg-zinc-800 text-zinc-100"
                      : "border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {s.repoFullName.split("/").pop()} ({new Date(s.createdAt).toLocaleDateString()})
                </Link>
              ))}
            </div>
          )}
        </Panel>

        {!findingsRes.ok ? (
          findingsRes.status === 404 ? (
            <EmptyState title="Findings endpoint pending">
              Waiting for <code className="font-mono">GET /scans/:id/findings</code> from the API service.
              Data contract: <code className="font-mono">packages/shared-types/src/finding.ts</code>.
            </EmptyState>
          ) : (
            <ApiError error={findingsRes.error} />
          )
        ) : (
          <FindingsExplorer findings={findingsRes.data.items} />
        )}
      </div>
    </>
  );
}