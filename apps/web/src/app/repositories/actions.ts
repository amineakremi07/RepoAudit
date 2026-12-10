"use server";

import { revalidatePath } from "next/cache";
import { CreateRepositoryRequestSchema, type GitProvider } from "@repoaudit/shared-types";
import { api } from "@/lib/api";

export type RegisterRepoState = {
  ok: boolean;
  message?: string;
};

function buildCloneUrl(provider: GitProvider, rawRepo: string): { fullName: string; cloneUrl: string } {
  const trimmed = rawRepo.trim().replace(/\.git$/, "");
  if (trimmed.startsWith("https://")) {
    const url = new URL(trimmed);
    const fullName = url.pathname.replace(/^\/+|\/+$/g, "");
    return { fullName, cloneUrl: `https://${url.hostname}/${fullName}.git` };
  }
  const host = provider === "github" ? "github.com" : "gitlab.com";
  const fullName = trimmed.replace(/^\/+|\/+$/g, "");
  return { fullName, cloneUrl: `https://${host}/${fullName}.git` };
}

export async function registerRepositoryAction(
  _prevState: RegisterRepoState,
  formData: FormData,
): Promise<RegisterRepoState> {
  const provider = String(formData.get("provider") ?? "github") as GitProvider;
  const repoInput = String(formData.get("repo") ?? "");
  const defaultBranch = String(formData.get("defaultBranch") ?? "main").trim() || "main";

  let normalized: { fullName: string; cloneUrl: string };
  try {
    normalized = buildCloneUrl(provider, repoInput);
  } catch {
    return { ok: false, message: "Enter a valid owner/repo slug or HTTPS repository URL." };
  }

  const parsed = CreateRepositoryRequestSchema.safeParse({
    provider,
    fullName: normalized.fullName,
    cloneUrl: normalized.cloneUrl,
    defaultBranch,
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Invalid repository details.";
    return { ok: false, message: firstIssue };
  }

  const res = await api.registerRepository(parsed.data);
  if (!res.ok) {
    if (res.status === 404) {
      return {
        ok: false,
        message: "POST /repositories is not available on the API yet (waiting for backend route merge).",
      };
    }
    if (res.status === 409) {
      return { ok: false, message: `${parsed.data.fullName} is already registered.` };
    }
    return { ok: false, message: res.error };
  }

  revalidatePath("/repositories");
  revalidatePath("/");
  return { ok: true, message: `Registered ${res.data.fullName} (${res.data.defaultBranch}).` };
}