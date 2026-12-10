import Link from "next/link";
import { SEVERITIES, type SeverityCounts } from "@repoaudit/shared-types";
import { ApiError, PageHeader, Panel, SeverityBadge, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const [health, scans, repos] = await Promise.all([api.health(), api.listScans(), api.listRepositories()]);

  const totals: SeverityCounts = {};
  if (scans.ok) {
    for (const s of scans.data.items) {
      for (const sev of SEVERITIES) totals[sev] = (totals[sev] ?? 0) + (s.summary?.[sev] ?? 0);
    }
  }

  return (
    <>
      <PageHeader title="Overview" subtitle="Security posture across all audited repositories." />

      {!health.ok ? (
        <ApiError error={health.error} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <Panel>
              <span className="font-mono text-[11px] uppercase tracking-wide text-zinc-400">Repositories</span>
              <p className="mt-2 font-mono text-2xl text-zinc-50">{repos.ok ? repos.data.items.length : "—"}</p>
            </Panel>
            {SEVERITIES.map((sev) => (
              <Panel key={sev}>
                <SeverityBadge severity={sev} />
                <p className="mt-2 font-mono text-2xl text-zinc-50">{totals[sev] ?? 0}</p>
              </Panel>
            ))}
          </div>

          <Panel>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-300">Recent scans</h2>
              <Link href="/repositories" className="text-xs text-zinc-400 hover:text-zinc-200">
                Manage repositories →
              </Link>
            </div>
            {scans.ok && scans.data.items.length > 0 ? (
              <ul className="divide-y divide-zinc-800">
                {scans.data.items.slice(0, 10).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-4 py-2 text-sm">
                    <span className="truncate font-mono text-zinc-200">{s.repoFullName}</span>
                    <StatusPill status={s.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500">
                No scans yet. Register a repository in{" "}
                <Link href="/repositories" className="underline hover:text-zinc-300">
                  Repositories
                </Link>{" "}
                or trigger <code className="font-mono">POST /scans</code>.
              </p>
            )}
            <p className="mt-3 font-mono text-[11px] text-zinc-600">queue driver: {health.data.queueDriver}</p>
          </Panel>
        </div>
      )}
    </>
  );
}