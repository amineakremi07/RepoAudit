"use client";

import { useActionState } from "react";
import { Panel } from "@/components/ui";
import { registerRepositoryAction, type RegisterRepoState } from "./actions";

const INITIAL_STATE: RegisterRepoState = { ok: false };

export function RegisterRepositoryForm() {
  const [state, formAction, isPending] = useActionState(registerRepositoryAction, INITIAL_STATE);

  return (
    <Panel>
      <h2 className="mb-3 text-sm font-medium text-zinc-200">Register repository</h2>
      <form action={formAction} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-2">
          <label htmlFor="provider" className="mb-1 block text-xs text-zinc-400">
            Provider
          </label>
          <select
            id="provider"
            name="provider"
            defaultValue="github"
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
          >
            <option value="github">GitHub</option>
            <option value="gitlab">GitLab</option>
          </select>
        </div>

        <div className="sm:col-span-6">
          <label htmlFor="repo" className="mb-1 block text-xs text-zinc-400">
            Repository (<span className="font-mono">owner/name</span> or HTTPS URL)
          </label>
          <input
            id="repo"
            name="repo"
            type="text"
            required
            placeholder="amineakremi07/RepoAudit"
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="defaultBranch" className="mb-1 block text-xs text-zinc-400">
            Default branch
          </label>
          <input
            id="defaultBranch"
            name="defaultBranch"
            type="text"
            defaultValue="main"
            className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
          />
        </div>

        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
          >
            {isPending ? "Adding..." : "Register"}
          </button>
        </div>
      </form>

      {state.message && (
        <p className={`mt-3 text-xs ${state.ok ? "text-emerald-400" : "text-sev-high"}`}>
          {state.message}
        </p>
      )}
    </Panel>
  );
}