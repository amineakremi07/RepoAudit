# Team Guide and Task Breakdown

Four roles, each with its own folders so people can work in parallel with few merge conflicts. Ownership is enforced through review requests in [`.github/CODEOWNERS`](../.github/CODEOWNERS).

| # | Role | GitHub handle |
|---|---|---|
| 1 | Backend & Core Infrastructure | `@amineakremi07` *(placeholder)* |
| 2 | Frontend & Full-Stack | `@whiteghost-cmd` |
| 3 | Supply Chain & Package Security | `@imen185` |
| 4 | AI & Automation | `@chihebbhy` |

No member holds a Project Manager title. Sprint tracking is automated (see [`tracker/README.md`](tracker/README.md)). Handles live in [`tracker/config.json`](tracker/config.json); after editing them run `node .github/scripts/sync-handles.mjs`.

## Roles

### Member 1: Backend & Core Infrastructure
- Fastify API, GitHub/GitLab webhooks, Postgres and Redis persistence, auth, scan worker orchestration, isolated SAST execution, repo size enforcement.
- **Code:**
  - `services/api/` (all of it)
  - `infra/` (Docker Compose, Postgres 17 migrations, Redis 7)
  - in `services/scanner/`: `src/index.ts` (worker entrypoint), `src/pipeline.ts`, `src/config.ts`, `src/results/`, `src/isolation/` (hardened clone and Docker sandbox runner), `src/sast/` (Semgrep runner), and the future `Dockerfile`
  - Co-owns `services/scanner/src/core/` with Member 3. `src/sast/severity.ts` is owned here and reviewed by Member 3.
- **First files to read:** `services/api/src/app.ts`, `services/api/src/routes/webhooks.ts`, `services/scanner/src/pipeline.ts`, `services/scanner/src/isolation/workspace.ts`, `services/scanner/src/isolation/sandbox.ts`, `infra/db/migrations/001_init.sql`.

### Member 2: Frontend & Full-Stack
- Next.js dashboard, repository registration UI, architecture docs, root configuration, CODEOWNERS and CI, cross-service integration.
- **Code:** `apps/web/` (Next.js 16 dashboard), `docs/`, root config (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`), `.github/CODEOWNERS` and CI. Co-owns `packages/shared-types/`, and `remediation.ts` with Member 4.
- **First files to read:** `apps/web/src/lib/api.ts`, `apps/web/src/app/repositories/page.tsx`, `packages/shared-types/src/index.ts`, `docs/ARCHITECTURE.md`.

### Member 3: Supply Chain & Package Security
- Static lockfile parsers (npm, pip, and more in Sprint 2), OSV.dev / CVE lookups, typosquatting rules, severity scoring rules.
- **Code:** co-owns `services/scanner/src/core/` with Member 1, reviews `sast/severity.ts`, and owns `services/scanner/src/supply-chain/`:
  - `manifests.ts`: lockfile parsers
  - `advisory-source.ts`: OSV client
  - `typosquat.ts`
  - `severity.ts`: CVSS scoring and contextual adjustments
  - `dependency-analyzer.ts`
- **First files to read:** `services/scanner/src/supply-chain/dependency-analyzer.ts`, `manifests.ts`, `severity.ts`, `services/scanner/src/core/analyzer.ts`.

### Member 4: AI & Automation
- Prompt engineering with untrusted-repo data framing, LLM provider adapters (mock, Anthropic, OpenAI-compatible), structured output validation, filtering of hallucinated finding IDs, automated patch suggestions.
- **Code:** `services/ai-advisor/` and the AI schemas in `packages/shared-types/src/remediation.ts` (`PatchSuggestion`, `KeyRisk`, `LlmReportOutput`, `RiskReport`), co-owned with Member 2.
- **First files to read:** `services/ai-advisor/src/core/advisor.ts`, `src/prompts/report.ts`, `src/core/redact.ts`, `src/providers/types.ts`.

## Shared surfaces and their reviewers

When a CODEOWNERS line lists several owners, GitHub requests a review from all of them, but **one approval satisfies the rule**. Getting approval from every listed owner on these surfaces is a team agreement:

| Surface | Reviewers |
|---|---|
| `packages/shared-types/` (whole package) | M2 Frontend & Full-Stack and every domain owner (M1, M3, M4) |
| `packages/shared-types/src/remediation.ts` | M4 AI & Automation (owner) and M2 Frontend & Full-Stack |
| `services/scanner/src/core/` (Analyzer contract, fingerprint, severity aggregation) | M1 Backend & Core Infrastructure and M3 Supply Chain & Package Security |
| `services/scanner/src/sast/severity.ts` | M1 Backend & Core Infrastructure (owner), reviewed by M3 Supply Chain & Package Security (keeps one severity scale) |
| `services/api/src/routes/`, `infra/db/migrations/` | M1 Backend & Core Infrastructure and M2 Frontend & Full-Stack |
| `.env.example` | M1 Backend & Core Infrastructure and M2 Frontend & Full-Stack |
| `docs/ARCHITECTURE.md` | M2 Frontend & Full-Stack and M1 Backend & Core Infrastructure |
| `docs/SECURITY.md` | All four roles |

## Task matrix

| Area | Frontend (M2) | Backend (M1) | Supply Chain (M3) | AI & Automation (M4) |
|---|---|---|---|---|
| Git integration | Repo registration UI, GitHub App vs PAT ADR | Webhooks, PR/MR events, allow-list, read-only token injection in the scanner | Not involved | Not involved |
| API | Route design review, auth UX | **Owns it**: routes, persistence, queue, auth, migrations | Not involved | Advisor ↔ API contract |
| Scanning: orchestration | Not involved | Worker, pipeline, workspace, sandbox, size/time limits | Not involved | Not involved |
| Scanning: SAST | Not involved | Semgrep runner and rule vendoring | Reviews severity mapping | Not involved |
| Scanning: supply chain | Not involved | Not involved | **Owns it**: lockfiles, OSV, typosquat, outdated checks | Not involved |
| Severity | Displays it | Aggregation (`core/severity.ts`), Semgrep mapping | **Owns the rules** (`supply-chain/severity.ts`) | Uses severity for prioritization |
| AI | Integration review | Triggers the advisor after a scan | Supplies supply-chain finding fixtures | **Owns it**: providers, prompts, validation, patches, evals |
| Dashboard | **Owns it** | Not involved | Not involved | Remediation data contract |
| Infra | Not involved | Compose, Dockerfiles, sandbox hardening | Not involved | Not involved |
| Docs | Architecture, README, sprint plan, user guide | SECURITY.md entries for API, isolation and infra | SECURITY.md entries for supply chain | SECURITY.md entries for AI/LLM |
| Testing | Web and integration tests | API, webhook, isolation and security regression tests | Parser, OSV, typosquat and scoring tests | Prompt-injection, grounding and output-validation tests |

## Onboarding (all members)

1. Prerequisites: Node ≥ 22, pnpm 11, Docker, git.
2. `pnpm install`, then `cp .env.example .env`. The template contains placeholders only.
3. Run `pnpm typecheck`, which must pass across all 5 packages. Run `pnpm build:web` before any dashboard PR.
4. Read `docs/ARCHITECTURE.md` and `docs/SECURITY.md`, then the "first files" for your role above.
5. Start the service you own (`pnpm dev:api`, `dev:scanner`, `dev:ai` or `dev:web`). See the README quickstart.

## Conventions

- Branches: `feat/<area>-<short>`, `fix/...` (areas: `web`, `api`, `scanner`, `sast`, `supply-chain`, `ai`, `infra`, `docs`). Open PRs into `main`, with the CODEOWNERS review required.
- Commits follow Conventional Commits, e.g. `feat(supply-chain): ...` or `fix(api): ...`.
- Every PR runs `pnpm typecheck` (CI in Sprint 1). Security-sensitive PRs (isolation, webhooks, parsers, prompts) include a test.
- Import style:
  - Inside `packages/shared-types`, imports have **no file extensions** (`./severity`), so Next/Turbopack can transpile the package from source.
  - Services use `.js` extensions (`./severity.js`).
- New code goes in its domain folder. Don't put supply-chain logic in `sast/`, or the reverse. Shared types between them belong in `core/`.
- Never commit secrets. Use `.env` locally and a secret manager for any shared environment.
