# ADR 001: Git Provider Authentication Strategy (GitHub App vs. Fine-Grained PAT)

- **Status:** Proposed
- **Date:** 2026-12-09
- **Owner:** M2 — Frontend & Full-Stack (`@whiteghost-cmd`)
- **Reviewers:** M1 — Backend & Core Infrastructure (`@amineakremi07`)

## Context

RepoAudit performs automated SAST (Semgrep) and software supply-chain analysis on private and public Git repositories. To execute scans safely and automatically, the platform requires:
1. **Read-only repository cloning** inside the isolated Docker scanner (`services/scanner/src/isolation/workspace.ts`) using short-lived credentials injected strictly via environment variables.
2. **Automated event triggers** for `pull_request` webhooks (`services/api/src/routes/webhooks.ts`).
3. **Zero user-credential custody** in the Next.js dashboard (`apps/web`) so developers never paste raw long-lived secrets into browser forms.

We evaluated two GitHub authentication mechanisms for Sprint 1: **GitHub Apps** and **Fine-Grained Personal Access Tokens (PATs)**.

## Options Considered

### Option 1: GitHub App (Recommended)
A registered RepoAudit GitHub App installed on target user or organization accounts with `Contents: Read-only` and `Metadata: Read-only` permissions.

* **Pros:**
  * **Short-lived tokens:** Installation access tokens expire automatically after **1 hour** and are minted on demand per scan job, drastically reducing blast radius if a container or env var is compromised.
  * **Identity decoupling:** Access is tied to the repository installation rather than an individual developer's account (scans do not break when team members rotate).
  * **Integrated webhooks:** Centralizes `pull_request` webhook delivery and signature verification (`GITHUB_WEBHOOK_SECRET`) without manual per-repo webhook setup.
  * **Higher API rate limits:** Scales with organization installations rather than sharing a single user's rate limit.
* **Cons:**
  * Requires managing an App ID and RSA private key (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`) to sign JWTs when minting installation tokens.

### Option 2: Fine-Grained Personal Access Token (PAT)
A user-generated token scoped to specific repositories with `Contents: Read-only` access.

* **Pros:**
  * Fast to generate manually for quick local testing.
  * No JWT signing flow needed in the API service.
* **Cons:**
  * **Long-lived secret risk:** Tokens live up to 365 days and require secure encrypted-at-rest storage in PostgreSQL plus rotation workflows.
  * **User-bound:** Revoking or modifying the creator's account breaks repository access for the entire team.
  * **Manual webhook setup:** Requires configuring webhooks and secrets individually on every repository.

## Decision

Adopt **GitHub App** authentication as RepoAudit's standard integration model for private repositories:
1. **Token Lifecycle:** `services/api` mints a short-lived installation token using the GitHub App credentials only when dispatching a scan job, passing it to `services/scanner` via runtime environment variables (never in clone URLs or logs).
2. **Dashboard UX (`apps/web`):** Users register repositories by selecting from their GitHub App installation rather than submitting raw access tokens.
3. **Local Dev Exception:** Contributors may use a local Fine-Grained PAT in `.env` (gitignored) solely for manual local testing, never committed or persisted in the database.

## Consequences

* **Environment Configuration:** `.env.example` must define `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, and `GITHUB_WEBHOOK_SECRET` (co-owned by `@amineakremi07` and `@whiteghost-cmd`).
* **Database Schema:** Repository records in PostgreSQL should store `installation_id` (and provider repo ID/slug) rather than encrypted user tokens.
* **Cross-Team Alignment:** `@amineakremi07` will consume these environment variables in `services/api` and `services/scanner/src/isolation/workspace.ts`, while `@whiteghost-cmd` will build the repository registration UI in `apps/web` around installation-backed repositories.