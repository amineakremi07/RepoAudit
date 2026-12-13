"use server";

import { revalidatePath } from "next/cache";
import { api, type PatchDecision } from "@/lib/api";

export type PatchDecisionState = {
  ok: boolean;
  decision?: Exclude<PatchDecision, "pending">;
  message?: string;
};

export async function decidePatchAction(
  scanId: string,
  patchRef: string,
  decision: Exclude<PatchDecision, "pending">,
): Promise<PatchDecisionState> {
  const res = await api.submitPatchDecision(scanId, patchRef, decision);
  if (!res.ok) {
    if (res.status === 404) {
      return {
        ok: false,
        message: "Patch decision endpoint is not available on the API yet (waiting for Sprint 3 route).",
      };
    }
    return { ok: false, message: res.error };
  }

  revalidatePath("/remediation");
  return {
    ok: true,
    decision,
    message:
      decision === "accepted"
        ? "Patch marked as accepted for manual PR creation."
        : "Patch suggestion rejected.",
  };
}