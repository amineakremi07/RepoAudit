import type { ScanJob } from "@repoaudit/shared-types";
import { ApiError, EmptyState, PageHeader, Panel, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { RegisterRepositoryForm } from "./register-repository-form";

export const dynamic = "force-dynamic";

export default async function RepositoriesPage() {
  const [reposRes, scansRes] = await Promise.all([api.listRepositories(), api.listScans()]);

  const latestScanByRepo = new Map<string, ScanJob>();
  if (scansRes.ok) {
    for (const scan of scansRes.data.items) {
      const key = `${scan.provider}:${scan.repoFullName}`;
      if (!latestScanByRepo.has(key)) latestScanByRepo.set(key, scan);
    }
  }

  return (
    <>
      <PageHeader title="Repositories" subtitle="GitHub and GitLab repositories connected to RepoAudit." />

      <div className="space-y-6">
        <RegisterRepositoryForm />

        {!reposRes.ok ? (
          reposRes.status === 404 ? (
            <EmptyState title="Repositories endpoint pending">
              Waiting for <code className="font-mono">GET /repositories</code> from the API service.
            </EmptyState>
          ) : (
            <ApiError error={reposRes.error} />
          )
        ) : reposRes.data.items.length === 0 ? (
          <EmptyState title="No repositories registered yet">
            Register a GitHub or GitLab repository above to enable automated security scans.
          </EmptyState>
        ) : (
          <Panel className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-800 text-xs text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Repository</th>
                  <th className="px-4 py-2.5 font-medium">Provider</th>
                  <th className="px-4 py-2.5 font-medium">Default branch</th>
                  <th className="px-4 py-2.5 font-medium">Registered</th>
                  <th className="px-4 py-2.5 font-medium">Latest scan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {reposRes.data.items.map((repo) => {
                  const latestScan = latestScanByRepo.get(`${repo.provider}:${repo.fullName}`);
                  return (
                    <tr key={repo.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-zinc-100">{repo.fullName}</div>
                        <div className="font-mono text-[11px] text-zinc-500">{repo.cloneUrl}</div>
                      </td>
                      <td className="px-4 py-2.5 capitalize text-zinc-300">{repo.provider}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-400">{repo.defaultBranch}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-500">
                        {new Date(repo.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5">
                        {latestScan ? (
                          <StatusPill status={latestScan.status} />
                        ) : (
                          <span className="font-mono text-xs text-zinc-500">never scanned</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        )}
      </div>
    </>
  );
}