"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  Info,
  Lightbulb,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  FieldError,
  FieldHint,
  Input,
  Label,
  Select,
  Textarea,
} from "@/components/ui/form-controls";
import { useToast } from "@/components/ui/toast";
import { isDemoMode } from "@/lib/config";
import { EXAMPLE_IDEAS } from "@/lib/mock-data/examples";
import { useProjects } from "@/lib/providers/project-provider";
import { INDUSTRY_OPTIONS } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { CreateProjectInput } from "@/types";

type FormField = keyof CreateProjectInput;
type FormErrors = Partial<Record<FormField, string>>;

const NEXT_STEPS = [
  {
    title: "Requirements are extracted",
    description: "Each stated need becomes a separate requirement with the exact source sentence attached.",
  },
  {
    title: "Gaps and questions are prepared",
    description: "Missing details, assumptions, risks, and dependencies turn into focused client questions.",
  },
  {
    title: "You review and clarify",
    description: "Answer questions, approve what is agreed, and generate an audited project brief.",
  },
];

export function NewProjectView() {
  const router = useRouter();
  const { toast } = useToast();
  const { createProject } = useProjects();

  const [form, setForm] = useState<CreateProjectInput>({
    title: "",
    description: "",
    industry: INDUSTRY_OPTIONS[0],
    initialIdea: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadedExample, setLoadedExample] = useState<string | null>(null);

  function updateField<K extends FormField>(field: K, value: CreateProjectInput[K]) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    if (banner) setBanner(null);
    if (field !== "industry") setLoadedExample(null);
  }

  function validate(): FormErrors {
    const next: FormErrors = {};
    if (form.title.trim().length < 3) {
      next.title = "Give the project a name with at least 3 characters.";
    }
    if (form.description.trim().length < 10) {
      next.description = "Add a short description of at least 10 characters.";
    }
    if (!form.industry) {
      next.industry = "Choose the closest industry or project category.";
    }
    if (form.initialIdea.trim().length < 30) {
      next.initialIdea =
        "Add at least 30 characters so the analysis has enough to work with.";
    }
    return next;
  }

  function loadExample(exampleId: string) {
    const example = EXAMPLE_IDEAS.find((item) => item.id === exampleId);
    if (!example) return;
    setForm({
      title: example.title,
      description: example.description,
      industry: example.industry,
      initialIdea: example.initialIdea,
    });
    setErrors({});
    setBanner(null);
    setLoadedExample(example.id);
    toast({
      title: "Example loaded",
      description: "You can edit every field before creating the project.",
      variant: "info",
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstField = Object.keys(nextErrors)[0];
      document.getElementById(`project-${firstField}`)?.focus();
      return;
    }

    setSubmitting(true);
    setBanner(null);
    try {
      const project = await createProject({
        title: form.title.trim(),
        description: form.description.trim(),
        industry: form.industry,
        initialIdea: form.initialIdea.trim(),
      });
      const analysisFailure = project.activity.find(
        (event) => event.type === "analysis_failed",
      );
      toast({
        title: project.requirements.length > 0 ? "Project created" : "Project saved, analysis failed",
        description:
          project.requirements.length > 0
            ? `${project.requirements.length} requirements, ${project.gaps.length} risks and ${project.questions.length} clarification questions are ready to review.`
            : analysisFailure?.detail ??
              "The AI analysis did not finish. Open the project to retry.",
        variant: project.requirements.length > 0 ? "success" : "error",
      });
      router.push(`/projects/${project.id}`);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "The project could not be created. Please try again.";
      setBanner(message);
      toast({ title: "Project not created", description: message, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg py-1 text-[13px] font-medium text-slate-400 transition hover:text-white"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to dashboard
        </Link>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
              New project
            </p>
            <h1 className="mt-2.5 text-balance text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">
              Start with the idea. Briefly AI will structure the rest.
            </h1>
            <p className="mt-3 text-[15px] leading-7 text-slate-400">
              Capture the client’s words without polishing them. The gaps and vague
              phrases are exactly what the analysis needs to find.
            </p>
          </div>
          <Badge tone="violet" className="w-fit" dot>
            Step 1 · Capture
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
        <Card className="min-w-0 p-5 sm:p-7">
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="project-title">Project name</Label>
                <Input
                  id="project-title"
                  name="title"
                  type="text"
                  placeholder="e.g. Hearth & Crumb — Online Bakery"
                  value={form.title}
                  onChange={(event) => updateField("title", event.target.value)}
                  error={Boolean(errors.title)}
                  aria-describedby={errors.title ? "project-title-error" : undefined}
                  disabled={submitting}
                  autoComplete="off"
                />
                <span id="project-title-error">
                  <FieldError>{errors.title}</FieldError>
                </span>
              </div>

              <div className="space-y-2">
                <Label htmlFor="project-industry">Industry or category</Label>
                <Select
                  id="project-industry"
                  name="industry"
                  value={form.industry}
                  onChange={(event) => updateField("industry", event.target.value)}
                  error={Boolean(errors.industry)}
                  aria-describedby={errors.industry ? "project-industry-error" : undefined}
                  disabled={submitting}
                >
                  {INDUSTRY_OPTIONS.map((industry) => (
                    <option key={industry} value={industry}>
                      {industry}
                    </option>
                  ))}
                </Select>
                <span id="project-industry-error">
                  <FieldError>{errors.industry}</FieldError>
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-description">Short description</Label>
              <Textarea
                id="project-description"
                name="description"
                rows={3}
                placeholder="One or two lines that explain the project for your workspace."
                value={form.description}
                onChange={(event) => updateField("description", event.target.value)}
                error={Boolean(errors.description)}
                aria-describedby={errors.description ? "project-description-error" : "project-description-hint"}
                disabled={submitting}
                className="min-h-[92px]"
              />
              <span id="project-description-error">
                <FieldError>{errors.description}</FieldError>
              </span>
              {!errors.description ? (
                <div id="project-description-hint">
                  <FieldHint>Keep it short. The detailed idea goes in the next field.</FieldHint>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex items-end justify-between gap-3">
                <Label htmlFor="project-initialIdea">Initial client idea</Label>
                <span
                  className={cn(
                    "text-[11px]",
                    form.initialIdea.trim().length >= 30 ? "text-emerald-300/80" : "text-slate-500",
                  )}
                >
                  {form.initialIdea.trim().length} characters
                </span>
              </div>
              <Textarea
                id="project-initialIdea"
                name="initialIdea"
                rows={11}
                placeholder="Paste or type the idea as the client described it. For example: “I want a website for my bakery where customers can order cakes online…”"
                value={form.initialIdea}
                onChange={(event) => updateField("initialIdea", event.target.value)}
                error={Boolean(errors.initialIdea)}
                aria-describedby={errors.initialIdea ? "project-initialIdea-error" : "project-initialIdea-hint"}
                disabled={submitting}
                className="min-h-[250px] text-[15px] leading-7"
              />
              <span id="project-initialIdea-error">
                <FieldError>{errors.initialIdea}</FieldError>
              </span>
              <div
                id="project-initialIdea-hint"
                className="flex items-start gap-2.5 rounded-xl border border-violet-400/15 bg-violet-500/[0.06] px-3.5 py-3 text-xs leading-5 text-violet-100/80"
              >
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet-300" aria-hidden />
                Write it as the client said it. Do not clean it up — gaps, vague wording, and
                assumptions are useful evidence for the analysis.
              </div>
            </div>

            {banner ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-[13px] leading-5 text-rose-100"
              >
                {banner}
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-3 border-t border-white/[0.07] pt-6 sm:flex-row sm:items-center sm:justify-between">
              <Link
                href="/dashboard"
                className={buttonStyles("ghost", "md", "justify-center")}
                aria-disabled={submitting}
                onClick={(event) => {
                  if (submitting) event.preventDefault();
                }}
              >
                Cancel
              </Link>
              <div className="flex flex-col items-stretch gap-2 sm:items-end">
                <Button
                  type="submit"
                  size="lg"
                  loading={submitting}
                  leftIcon={submitting ? undefined : <Sparkles className="size-4" aria-hidden />}
                  rightIcon={submitting ? undefined : <ArrowRight className="size-4" aria-hidden />}
                  className="w-full sm:w-auto"
                >
                  {submitting ? "Running the analysis agents…" : "Analyse idea & create project"}
                </Button>
                <p className="text-center text-[11px] text-slate-500 sm:text-right">
                  {submitting
                    ? "Extracting requirements, risks, and clarification questions."
                    : "You can review everything on the next screen."}
                </p>
              </div>
            </div>
          </form>
        </Card>

        <aside className="min-w-0 space-y-5">
          <Card className="p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-500/10 text-violet-200">
                <Lightbulb className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-white">Try an example</h2>
                <p className="text-[11px] text-slate-500">Load a realistic idea and edit it.</p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {EXAMPLE_IDEAS.map((example) => {
                const loaded = loadedExample === example.id;
                return (
                  <button
                    key={example.id}
                    type="button"
                    onClick={() => loadExample(example.id)}
                    disabled={submitting}
                    className={cn(
                      "group w-full rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:opacity-60",
                      loaded
                        ? "border-violet-400/35 bg-violet-500/[0.1]"
                        : "border-white/[0.07] bg-white/[0.022] hover:border-violet-400/25 hover:bg-white/[0.04]",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[13px] font-medium text-slate-100">
                        {loaded ? (
                          <Check className="size-3.5 text-emerald-300" aria-hidden />
                        ) : (
                          <BriefcaseBusiness className="size-3.5 text-slate-500" aria-hidden />
                        )}
                        {example.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300/90">
                        {loaded ? "Loaded" : "Use"}
                        {!loaded ? (
                          <ArrowUpRight
                            className="size-3 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                            aria-hidden
                          />
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">
                      {example.summary}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card variant="subtle" className="p-5">
            <h2 className="text-sm font-semibold text-white">What happens next</h2>
            <ol className="mt-4 space-y-4">
              {NEXT_STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 font-mono text-[10px] text-violet-200">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[13px] font-medium text-slate-100">{step.title}</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.018] p-4 text-[11px] leading-5 text-slate-500">
            <Info className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
            <p>
              {isDemoMode ? (
                <>
                  <span className="font-medium text-slate-300">Mock analysis:</span> this
                  frontend uses a local rule-based analyser. No AI request is made and no key
                  is exposed.
                </>
              ) : (
                <>
                  <span className="font-medium text-slate-300">Server-side AI analysis:</span>{" "}
                  your idea is analysed by the server. The AI key is never sent to the browser.
                </>
              )}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
