import "server-only";
import type {
  CreateRepositoryRequest,
  CreateScanRequest,
  Repository,
  ScanJob,
} from "@repoaudit/shared-types";

/**
 * Server-side API client. Pages and Server Actions run on the Next.js server, so the browser
 * never talks to the API directly (no CORS surface, no tokens in the client bundle).
 */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        if (body.message) detail = body.message;
        else if (body.error) detail = body.error;
      } catch {
        // Non-JSON error body; keep HTTP status fallback.
      }
      return { ok: false, error: detail, status: res.status };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, error: `API unreachable at ${API_URL}` };
  }
}

function get<T>(path: string): Promise<ApiResult<T>> {
  return request<T>(path);
}

function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const api = {
  health: () => get<{ status: string; queueDriver: string }>("/health"),
  listRepositories: () => get<{ items: Repository[] }>("/repositories"),
  registerRepository: (input: CreateRepositoryRequest) => post<Repository>("/repositories", input),
  listScans: () => get<{ items: ScanJob[] }>("/scans"),
  createScan: (input: CreateScanRequest) => post<ScanJob>("/scans", input),
};