"use client";

import { useState, useTransition } from "react";
import { Panel } from "@/components/ui";
import type { PatchDecision, ReviewablePatch } from "@/lib/api";
import { decidePatchAction } from "./actions";

function UnifiedDiffViewer({ diff }: { diff: string }) {
  const lines = diff.split("\n");
  return (
    <pre className="overflow-x-auto rounded border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed">
      {lines.map((line, idx) => {
        let lineClass = "text-zinc-300";
        if (line.startsWith("+++") || line.startsWith("---")) lineClass = "text-zinc-400 font-semibold";
        else if (line.startsWith("+")) lineClass = "bg-emerald-950/50 text-emerald-300";
        else if (line.startsWith("-")) lineClass = "bg-rose-950/50 text-rose-300";
        else if (line.startsWith("@@")) lineClass = "text-sky-400";

        return (
          <div key={idx} className={`px-1 ${lineClass}`}>
            {line || " "}
          </div>
        );
      })}
    </pre>
  );
}

export function PatchReviewCard({
  scanId,
  index,
  patch,
}: {
  scanId: string;
  index: number;
  patch: ReviewablePatch;
}) {
  const [decision, setDecision] = useState<PatchDecision>(patch.decision ?? "pending");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const patchRef = patch.id ?? String(index);

  function handleDecision(next: Exclude<PatchDecision, "pending">) {
    startTransition(async () => {
      const res = await decidePatchAction(scanId, patchRef, next);
      if (res.ok && res.decision) {
        setDecision(res.decision);
      }
      if (res.message) setFeedback(res.message);
    });
  }

  return (
    <Panel className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium text-zinc-100">{patch.title}</h3>
          <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] uppercase text-zinc-300">
            confidence: {patch.confidence}
          </span>
        </div>
        <span
          className={`font-mono text-xs uppercase ${
            decision === "accepted"
              ? "text-emerald-400"
              : decision === "rejected"
                ? "text-rose-400"
                : "text-zinc-400"
          }`}
        >
          ● {decision}
        </span>
      </div>

      <p className="text-sm text-zinc-400">{patch.rationale}</p>

      <UnifiedDiffViewer diff={patch.unifiedDiff} />

      {patch.reviewNotes.length > 0 && (
        <div className="rounded border border-zinc-800 bg-zinc-950/60 p-3">
          <p className="mb-1.5 text-xs font-medium text-zinc-300">Reviewer verification checklist</p>
          <ul className="list-inside list-disc space-y-1 text-xs text-zinc-400">
            {patch.reviewNotes.map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="font-mono text-[11px] text-zinc-500">
          Addresses {patch.findingIds.length} finding(s)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPending || decision === "accepted"}
            onClick={() => handleDecision("accepted")}
            className="rounded bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-emerald-500/30 disabled:opacity-40"
          >
            Accept patch
          </button>
          <button
            type="button"
            disabled={isPending || decision === "rejected"}
            onClick={() => handleDecision("rejected")}
            className="rounded bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-300 ring-1 ring-rose-500/40 transition hover:bg-rose-500/30 disabled:opacity-40"
          >
            Reject
          </button>
        </div>
      </div>

      {feedback && <p className="text-xs text-zinc-400">{feedback}</p>}
    </Panel>
  );
}