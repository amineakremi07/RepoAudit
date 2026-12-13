import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CloneUrlSchema,
  CreateScanRequestSchema,
  GitRefSchema,
  isAllowedCloneHost,
  LlmReportOutputSchema,
  RepoFullNameSchema,
} from "./index";

describe("repository security schemas", () => {
  it("allows valid HTTPS GitHub and GitLab clone URLs matching provider", () => {
    assert.equal(isAllowedCloneHost("github", "https://github.com/amineakremi07/RepoAudit.git"), true);
    assert.equal(isAllowedCloneHost("gitlab", "https://gitlab.com/group/sub/project.git"), true);
  });

  it("blocks SSRF hosts, embedded credentials, and non-HTTPS URLs", () => {
    assert.equal(isAllowedCloneHost("github", "https://evil.example.com/owner/repo.git"), false);
    assert.equal(isAllowedCloneHost("github", "https://gitlab.com/owner/repo.git"), false);
    assert.equal(isAllowedCloneHost("github", "https://user:token@github.com/owner/repo.git"), false);
    assert.equal(isAllowedCloneHost("github", "http://github.com/owner/repo.git"), false);
    assert.equal(CloneUrlSchema.safeParse("git@github.com:owner/repo.git").success, false);
    assert.equal(CloneUrlSchema.safeParse("file:///etc/passwd").success, false);
  });

  it("validates owner/name and nested GitLab group slugs", () => {
    assert.equal(RepoFullNameSchema.safeParse("amineakremi07/RepoAudit").success, true);
    assert.equal(RepoFullNameSchema.safeParse("org/sub-group/repo.v2").success, true);
    assert.equal(RepoFullNameSchema.safeParse("single-segment").success, false);
    assert.equal(RepoFullNameSchema.safeParse("owner//repo").success, false);
assert.equal(RepoFullNameSchema.safeParse("owner/repo with spaces").success, false);
  });
});

describe("scan and git ref validation", () => {
  it("accepts valid branches, tags, and commit SHAs", () => {
    assert.equal(GitRefSchema.safeParse("main").success, true);
    assert.equal(GitRefSchema.safeParse("feat/web-dashboard").success, true);
    assert.equal(GitRefSchema.safeParse("v1.0.0").success, true);
  });

  it("rejects git option injection and path traversal in refs", () => {
    assert.equal(GitRefSchema.safeParse("--upload-pack=evil").success, false);
    assert.equal(GitRefSchema.safeParse("-c").success, false);
    assert.equal(GitRefSchema.safeParse("main..HEAD").success, false);
    assert.equal(GitRefSchema.safeParse("branch;rm -rf /").success, false);
  });

  it("applies default analyzers on CreateScanRequestSchema", () => {
    const parsed = CreateScanRequestSchema.parse({
      provider: "github",
      repoFullName: "amineakremi07/RepoAudit",
      cloneUrl: "https://github.com/amineakremi07/RepoAudit.git",
    });
    assert.deepEqual(parsed.analyzers, ["sast", "supply_chain"]);
  });
});

describe("AI remediation schema", () => {
  it("validates structured LLM report output", () => {
    const valid = LlmReportOutputSchema.safeParse({
      overallRisk: "high",
      executiveSummary: "One SQL injection risk detected in auth handler.",
      keyRisks: [
        {
          title: "Unsanitized SQL query",
          severity: "high",
          findingIds: ["11111111-1111-4111-8111-111111111111"],
          explanation: "User input is concatenated directly into SQL.",
        },
      ],
      patches: [],
    });
    assert.equal(valid.success, true);
  });
});