"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/form-controls";
import { useToast } from "@/components/ui/toast";
import { useProjects } from "@/lib/providers/project-provider";

interface ProjectActionsProps {
  projectId: string;
  title: string;
  description: string;
}

export function ProjectActions({ projectId, title, description }: ProjectActionsProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { updateProject, deleteProject } = useProjects();
  const [mode, setMode] = useState<"edit" | "delete" | null>(null);
  const [nextTitle, setNextTitle] = useState(title);
  const [nextDescription, setNextDescription] = useState(description);
  const [errors, setErrors] = useState<{ title?: string; description?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  function openEdit() {
    setNextTitle(title);
    setNextDescription(description);
    setErrors({});
    setMode("edit");
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { title?: string; description?: string } = {};
    if (nextTitle.trim().length < 3) {
      nextErrors.title = "Give the project a name with at least 3 characters.";
    }
    if (nextDescription.trim().length < 10) {
      nextErrors.description = "Add a short description of at least 10 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await updateProject(projectId, {
        title: nextTitle.trim(),
        description: nextDescription.trim(),
      });
      toast({
        title: "Project updated",
        description: "Your changes were saved.",
        variant: "success",
      });
      setMode(null);
    } catch (error) {
      setErrors({
        form:
          error instanceof Error && error.message
            ? error.message
            : "The project could not be updated. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    setErrors({});
    try {
      await deleteProject(projectId);
      toast({
        title: "Project deleted",
        description: "The project was removed from your workspace.",
        variant: "success",
      });
      setMode(null);
      router.push("/dashboard");
    } catch (error) {
      setErrors({
        form:
          error instanceof Error && error.message
            ? error.message
            : "The project could not be deleted. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={openEdit}
        leftIcon={<Pencil className="size-4" aria-hidden />}
        className="justify-center"
      >
        Edit project
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="md"
        onClick={() => {
          setErrors({});
          setMode("delete");
        }}
        leftIcon={<Trash2 className="size-4" aria-hidden />}
        className="justify-center text-rose-300 hover:text-rose-200"
      >
        Delete project
      </Button>

      {mode === "edit" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit project"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-[#111426] p-6 text-left shadow-2xl"
          >
            <h2 className="text-lg font-semibold text-white">Edit project</h2>
            <div className="space-y-2">
              <Label htmlFor="edit-project-title">Project name</Label>
              <Input
                id="edit-project-title"
                name="title"
                value={nextTitle}
                onChange={(event) => {
                  setNextTitle(event.target.value);
                  setErrors((current) => ({ ...current, title: undefined, form: undefined }));
                }}
                error={Boolean(errors.title)}
                disabled={busy}
                autoComplete="off"
              />
              <FieldError>{errors.title}</FieldError>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-project-description">Short description</Label>
              <Textarea
                id="edit-project-description"
                name="description"
                rows={3}
                value={nextDescription}
                onChange={(event) => {
                  setNextDescription(event.target.value);
                  setErrors((current) => ({ ...current, description: undefined, form: undefined }));
                }}
                error={Boolean(errors.description)}
                disabled={busy}
              />
              <FieldError>{errors.description}</FieldError>
            </div>
            {errors.form ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-[13px] leading-5 text-rose-100"
              >
                {errors.form}
              </p>
            ) : null}
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Save changes
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {mode === "delete" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete project"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#111426] p-6 text-left shadow-2xl">
            <h2 className="text-lg font-semibold text-white">Delete this project?</h2>
            <p className="text-sm leading-6 text-slate-300">
              This removes the project, its requirements, questions, briefs and activity. This
              action cannot be undone.
            </p>
            {errors.form ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-[13px] leading-5 text-rose-100"
              >
                {errors.form}
              </p>
            ) : null}
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={busy}
                onClick={() => {
                  void handleDelete();
                }}
              >
                Delete permanently
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
