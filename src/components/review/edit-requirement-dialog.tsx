"use client";

import { useState, type FormEvent } from "react";
import { Lock, Quote } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldHint,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useProjects } from "@/lib/providers/project-provider";
import {
  PRIORITY_META,
  REQUIREMENT_CATEGORIES,
  REQUIREMENT_CATEGORY_LABELS,
  SOURCE_TYPE_LABELS,
} from "@/lib/status";
import type {
  Priority,
  Requirement,
  RequirementCategory,
} from "@/types";

interface EditRequirementDialogProps {
  requirement: Requirement;
  projectId: string;
  onClose: () => void;
}

export function EditRequirementDialog({
  requirement,
  projectId,
  onClose,
}: EditRequirementDialogProps) {
  const { updateRequirement } = useProjects();
  const { toast } = useToast();

  const [title, setTitle] = useState(requirement.title);
  const [description, setDescription] = useState(requirement.description);
  const [category, setCategory] = useState<RequirementCategory>(requirement.category);
  const [priority, setPriority] = useState<Priority>(requirement.priority);
  const [errors, setErrors] = useState<{ title?: string; description?: string }>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function validate() {
    const next: { title?: string; description?: string } = {};
    if (title.trim().length < 4) {
      next.title = "Use at least 4 characters for the requirement title.";
    }
    if (description.trim().length < 12) {
      next.description = "Describe the requirement in at least 12 characters.";
    }
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const first = nextErrors.title ? "edit-requirement-title" : "edit-requirement-description";
      document.getElementById(first)?.focus();
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      await updateRequirement(projectId, requirement.id, {
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
      });
      toast({
        title: "Requirement updated",
        description: `${requirement.code} wording was saved. Evidence, classification, and approval status were not changed.`,
        variant: "success",
      });
      onClose();
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "The requirement could not be updated. Please try again.";
      setBanner(message);
      toast({ title: "Update failed", description: message, variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Edit requirement wording"
      description={`${requirement.code} · Edit the analyst wording without touching the source evidence.`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-requirement-form"
            loading={saving}
            leftIcon={saving ? undefined : <Lock className="size-3.5" aria-hidden />}
          >
            Save wording
          </Button>
        </>
      }
    >
      <form id="edit-requirement-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-500/[0.065] p-3.5">
          <Lock className="mt-0.5 size-4 shrink-0 text-amber-200" aria-hidden />
          <p className="text-xs leading-5 text-amber-100/85">
            <span className="font-medium text-amber-100">Evidence is locked.</span>{" "}
            Classification, source, evidence, and approval stay attached to the original
            client input. Changing wording does not confirm an assumption or approve scope.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="edit-requirement-title">Requirement title</Label>
          <Input
            id="edit-requirement-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: undefined }));
              if (banner) setBanner(null);
            }}
            error={Boolean(errors.title)}
            aria-describedby={errors.title ? "edit-title-error" : undefined}
            disabled={saving}
            autoComplete="off"
          />
          <span id="edit-title-error">
            <FieldError>{errors.title}</FieldError>
          </span>
        </div>

        <div className="space-y-2">
          <Label htmlFor="edit-requirement-description">Description</Label>
          <Textarea
            id="edit-requirement-description"
            rows={4}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setErrors((current) => ({ ...current, description: undefined }));
              if (banner) setBanner(null);
            }}
            error={Boolean(errors.description)}
            aria-describedby={errors.description ? "edit-description-error" : "edit-description-hint"}
            disabled={saving}
          />
          <span id="edit-description-error">
            <FieldError>{errors.description}</FieldError>
          </span>
          {!errors.description ? (
            <div id="edit-description-hint">
              <FieldHint>
                Keep the meaning the same. If scope needs to change, use the review decision
                instead of editing the evidence.
              </FieldHint>
            </div>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="edit-requirement-category">Category</Label>
            <Select
              id="edit-requirement-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as RequirementCategory)}
              disabled={saving}
            >
              {REQUIREMENT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {REQUIREMENT_CATEGORY_LABELS[item]}
                </option>
              ))}
            </Select>
            <FieldHint>Category decides which section of the brief lists this item.</FieldHint>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-requirement-priority">Priority</Label>
            <Select
              id="edit-requirement-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority)}
              disabled={saving}
            >
              {(Object.keys(PRIORITY_META) as Priority[]).map((item) => (
                <option key={item} value={item}>
                  {PRIORITY_META[item].label}
                </option>
              ))}
            </Select>
            <FieldHint>Priority is the delivery importance, not the classification.</FieldHint>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">
            <Quote className="size-3.5 text-violet-300/80" aria-hidden />
            Source evidence · read only
          </div>
          <p className="mt-2.5 text-sm leading-6 text-slate-200">“{requirement.evidence}”</p>
          <p className="mt-2 text-[11px] text-slate-500">
            Source: {SOURCE_TYPE_LABELS[requirement.sourceType]} · Code: {requirement.code}
          </p>
        </div>

        {banner ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-[13px] leading-5 text-rose-100"
          >
            {banner}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
