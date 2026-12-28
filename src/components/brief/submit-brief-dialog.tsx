"use client";

import { AUDIT_STATUS_META } from "@/lib/status";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { Brief, SubmitProjectInput } from "@/types";

interface SubmitBriefDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brief: Brief;
  loading: boolean;
  onSubmit: (input: SubmitProjectInput) => void | Promise<void>;
}

const ITEMS: Array<{ key: keyof SubmitProjectInput; label: string; hint: string }> = [
  {
    key: "briefReviewed",
    label: "I reviewed the latest brief",
    hint: "The overview, scope, requirements and acceptance criteria reflect the project.",
  },
  {
    key: "scopeConfirmed",
    label: "The scope and exclusions are correct",
    hint: "Out-of-scope items and rejected requirements are left out of delivery.",
  },
  {
    key: "unresolvedUnderstood",
    label: "I understand the unresolved items",
    hint: "Open questions, assumptions and audit findings are still visible for the developer.",
  },
];

export function SubmitBriefDialog({
  open,
  onOpenChange,
  brief,
  loading,
  onSubmit,
}: SubmitBriefDialogProps) {
  const [checked, setChecked] = useState<Record<keyof SubmitProjectInput, boolean>>({
    briefReviewed: false,
    scopeConfirmed: false,
    unresolvedUnderstood: false,
  });

  const complete =
    checked.briefReviewed && checked.scopeConfirmed && checked.unresolvedUnderstood;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onOpenChange(false);
      }}
      title={`Submit brief v${brief.version} for developer review?`}
      description="The developer receives this exact version with the current requirements, audit findings and open items."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            loading={loading}
            disabled={!complete || loading}
            onClick={() => {
              void onSubmit({
                briefReviewed: true,
                scopeConfirmed: true,
                unresolvedUnderstood: true,
              });
            }}
          >
            Submit for review
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {ITEMS.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5"
          >
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-violet-500"
              checked={checked[item.key]}
              disabled={loading}
              onChange={(event) =>
                setChecked((current) => ({ ...current, [item.key]: event.target.checked }))
              }
            />
            <span>
              <span className="block text-sm font-medium text-slate-100">{item.label}</span>
              <span className="mt-0.5 block text-xs leading-5 text-slate-500">{item.hint}</span>
            </span>
          </label>
        ))}
        {brief.auditStatus !== "pass" ? (
          <p className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3.5 py-3 text-[11px] leading-5 text-amber-100/80">
            The audit result for this brief is “{AUDIT_STATUS_META[brief.auditStatus].label}”. Open items stay attached to the
            submission for the developer.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
