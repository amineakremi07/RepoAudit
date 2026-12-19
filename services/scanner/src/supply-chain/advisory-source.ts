import type { Ecosystem } from "@repoaudit/shared-types";
import type { DeclaredDependency } from "./manifests.js";

export interface AdvisoryMatch {
  dependency: DeclaredDependency;
  advisoryId: string;
}

/**
 * Port for vulnerability databases. RepoAudit ships NO bundled advisory data;
 * it queries authoritative sources (OSV.dev, GitHub Advisory DB, ...).
 */
export interface AdvisorySource {
  readonly name: string;
  findVulnerabilities(deps: DeclaredDependency[]): Promise<AdvisoryMatch[]>;
}
/** OSV.dev accepts at most 1000 queries per /querybatch call. */
export const MAX_BATCH_SIZE = 1000;
const REQUEST_TIMEOUT_MS = 30_000;

/** Thrown on HTTP errors (5xx, 429...), network failures and timeouts. */
export class OsvRequestError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "OsvRequestError";
  }
}

type OsvBatchResponse = { results?: Array<{ vulns?: Array<{ id: string }> }> };

const OSV_ECOSYSTEM: Partial<Record<Ecosystem, string>> = {
  npm: "npm",
  pypi: "PyPI",
  maven: "Maven",
  go: "Go",
  cargo: "crates.io",
  rubygems: "RubyGems",
};

/**
 * OSV.dev batch query (https://google.github.io/osv.dev/post-v1-querybatch/).
 * Runs in the worker process, NOT the sandbox: only package names + versions leave the host,
 * never source code.
 *
 * Sprint 2 TODO (Supply Chain): fetch /vulns/{id} for summary, CVSS, aliases and fixed versions;
 * add caching + pagination (`next_page_token`).
 */
export class OsvAdvisorySource implements AdvisorySource {
  readonly name = "osv";

  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs: number = REQUEST_TIMEOUT_MS,
  ) {}

  async findVulnerabilities(deps: DeclaredDependency[]): Promise<AdvisoryMatch[]> {
    const queryable = deps.filter((d) => OSV_ECOSYSTEM[d.ecosystem]);
    const matches: AdvisoryMatch[] = [];
    for (let i = 0; i < queryable.length; i += MAX_BATCH_SIZE) {
      const chunk = queryable.slice(i, i + MAX_BATCH_SIZE);
      const body = await this.postBatch(chunk);
      body.results?.forEach((r, idx) => {
        for (const v of r.vulns ?? []) matches.push({ dependency: chunk[idx]!, advisoryId: v.id });
      });
    }
    return matches;
  }

  private async postBatch(chunk: DeclaredDependency[]): Promise<OsvBatchResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.baseUrl}/querybatch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // Data minimization: ONLY ecosystem + name + version leave the host.
        body: JSON.stringify({
          queries: chunk.map((d) => ({ package: { name: d.name, ecosystem: OSV_ECOSYSTEM[d.ecosystem] }, version: d.version })),
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new OsvRequestError(`OSV querybatch failed: HTTP ${res.status}`, res.status);
      return (await res.json()) as OsvBatchResponse;
    } catch (err) {
      if (err instanceof OsvRequestError) throw err;
      if (controller.signal.aborted) {
        throw new OsvRequestError(`OSV querybatch timed out after ${this.timeoutMs} ms`);
      }
      throw new OsvRequestError(`OSV querybatch network error: ${(err as Error).message}`);
    } finally {
      clearTimeout(timer);
    }
  }
}
