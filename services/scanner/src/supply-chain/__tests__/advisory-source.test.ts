import { describe, it, expect, vi } from "vitest";
import { OsvAdvisorySource, OsvRequestError, MAX_BATCH_SIZE } from "../advisory-source.js";
import type { DeclaredDependency } from "../manifests.js";

const dep = (i: number): DeclaredDependency => ({
  ecosystem: "npm",
  name: `pkg-${i}`,
  version: "1.0.0",
  manifestPath: "/home/secret/package-lock.json",
  direct: true,
});

const deps = (n: number) => Array.from({ length: n }, (_, i) => dep(i));

const okResponse = (results: unknown[]) =>
  new Response(JSON.stringify({ results }), { status: 200, headers: { "content-type": "application/json" } });

const asFetch = (fn: unknown) => fn as unknown as typeof fetch;

const rawBody = (fetchMock: { mock: { calls: unknown[][] } }, call = 0) =>
  (fetchMock.mock.calls[call]![1] as RequestInit).body as string;

const sentBody = (fetchMock: { mock: { calls: unknown[][] } }, call = 0) =>
  JSON.parse(rawBody(fetchMock, call)) as { queries: unknown[] };

describe("OsvAdvisorySource", () => {
  it("maps returned vulns to the matching dependency", async () => {
    const fetchMock = vi.fn(async () => okResponse([{ vulns: [{ id: "GHSA-1" }, { id: "CVE-2" }] }, {}]));
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    const matches = await src.findVulnerabilities(deps(2));
    expect(matches.map((m) => `${m.dependency.name}:${m.advisoryId}`)).toEqual(["pkg-0:GHSA-1", "pkg-0:CVE-2"]);
  });

  it("returns [] and makes no network call for an empty list", async () => {
    const fetchMock = vi.fn();
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    expect(await src.findVulnerabilities([])).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("splits 2500 dependencies into 3 calls of 1000 / 1000 / 500", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const n = (JSON.parse(init.body as string) as { queries: unknown[] }).queries.length;
      return okResponse(Array.from({ length: n }, () => ({})));
    });
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    await src.findVulnerabilities(deps(2500));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect([0, 1, 2].map((i) => sentBody(fetchMock, i).queries.length)).toEqual([1000, 1000, 500]);
    expect(MAX_BATCH_SIZE).toBe(1000);
  });

  it("sends only ecosystem, name and version", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => okResponse([{}]));
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    await src.findVulnerabilities([dep(1)]);
    const raw = rawBody(fetchMock);
    expect(sentBody(fetchMock).queries[0]).toEqual({ package: { name: "pkg-1", ecosystem: "npm" }, version: "1.0.0" });
    expect(raw).not.toContain("manifestPath");
    expect(raw).not.toContain("/home/secret");
  });

  it("throws OsvRequestError on HTTP 503", async () => {
    const fetchMock = vi.fn(async () => new Response("down", { status: 503 }));
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    await expect(src.findVulnerabilities(deps(1))).rejects.toMatchObject({ name: "OsvRequestError", status: 503 });
  });

  it("throws OsvRequestError on rate limit (HTTP 429)", async () => {
    const fetchMock = vi.fn(async () => new Response("slow down", { status: 429 }));
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    await expect(src.findVulnerabilities(deps(1))).rejects.toMatchObject({ name: "OsvRequestError", status: 429 });
  });

  it("wraps network failures in OsvRequestError", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock));
    const p = src.findVulnerabilities(deps(1));
    await expect(p).rejects.toBeInstanceOf(OsvRequestError);
    await expect(p).rejects.toThrow(/network error/);
  });

  it("aborts a stalled request after the timeout", async () => {
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
    const src = new OsvAdvisorySource("https://osv.test/v1", asFetch(fetchMock), 20);
    await expect(src.findVulnerabilities(deps(1))).rejects.toThrow(/timed out/);
  });
});