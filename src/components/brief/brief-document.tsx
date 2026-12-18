import type { ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  Link2,
  Quote,
  UserRound,
  X,
} from "lucide-react";
import {
  APPROVAL_STATUS_META,
  AUDIT_STATUS_META,
  GAP_KIND_META,
  PRIORITY_META,
  QUESTION_STATUS_META,
  REQUIREMENT_STATUS_META,
  SEVERITY_META,
  type Tone,
} from "@/lib/status";
import { cn, formatDate, formatLongDate } from "@/lib/utils";
import type {
  Brief,
  BriefRequirement,
  Project,
} from "@/types";

const DOC_TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-600 ring-slate-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  slate: "bg-slate-100 text-slate-500 ring-slate-200",
};

function DocBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ring-1 ring-inset",
        DOC_TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

function PaperSection({
  number,
  title,
  children,
  description,
}: {
  number: string;
  title: string;
  children: ReactNode;
  description?: string;
}) {
  return (
    <section className="brief-section">
      <div className="flex items-baseline gap-3 border-b border-slate-200 pb-2.5">
        <span className="font-mono text-[10px] font-semibold tracking-[0.12em] text-violet-600">
          {number}
        </span>
        <h2 className="font-serif text-[1.35rem] font-semibold leading-snug tracking-[-0.01em] text-slate-900">
          {title}
        </h2>
      </div>
      {description ? (
        <p className="mt-3 text-[12.5px] leading-6 text-slate-500">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-[12.5px] leading-6 text-slate-500">
      {children}
    </p>
  );
}

function RequirementTable({
  requirements,
  emptyText,
}: {
  requirements: BriefRequirement[];
  emptyText: string;
}) {
  if (requirements.length === 0) return <EmptyNote>{emptyText}</EmptyNote>;
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[720px] border-collapse text-left align-top">
        <thead>
          <tr className="border-b border-slate-300 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            <th className="w-[74px] py-2 pr-3 font-semibold">ID</th>
            <th className="py-2 pr-4 font-semibold">Requirement and source evidence</th>
            <th className="w-[72px] py-2 pr-3 font-semibold">Priority</th>
            <th className="w-[116px] py-2 pr-3 font-semibold">Classification</th>
            <th className="w-[116px] py-2 font-semibold">Approval</th>
          </tr>
        </thead>
        <tbody>
          {requirements.map((requirement) => {
            const statusMeta = REQUIREMENT_STATUS_META[requirement.status];
            const approvalMeta = APPROVAL_STATUS_META[requirement.approvalStatus];
            const priorityMeta = PRIORITY_META[requirement.priority];
            return (
              <tr
                key={requirement.id}
                className="brief-row border-b border-slate-200/80 align-top last:border-b-0"
              >
                <td className="py-3.5 pr-3 align-top font-mono text-[10.5px] font-medium text-violet-700">
                  {requirement.code}
                </td>
                <td className="py-3.5 pr-4 align-top">
                  <p className="text-[12.5px] font-semibold leading-5 text-slate-900">
                    {requirement.title}
                  </p>
                  <p className="mt-1 text-[12px] leading-5 text-slate-600">
                    {requirement.description}
                  </p>
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] italic leading-5 text-slate-500">
                    <Quote className="mt-0.5 size-3 shrink-0 text-slate-400" aria-hidden />
                    <span>Evidence: “{requirement.evidence}”</span>
                  </p>
                </td>
                <td className="py-3.5 pr-3 align-top">
                  <DocBadge tone={priorityMeta.tone}>{priorityMeta.label}</DocBadge>
                </td>
                <td className="py-3.5 pr-3 align-top">
                  <DocBadge tone={statusMeta.tone}>{statusMeta.label}</DocBadge>
                </td>
                <td className="py-3.5 align-top">
                  <DocBadge tone={approvalMeta.tone}>{approvalMeta.label}</DocBadge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DocLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="flex size-8 items-center justify-center rounded-[9px] bg-gradient-to-br from-violet-600 to-indigo-600 text-white"
        aria-hidden
      >
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none">
          <path
            d="M6.5 7.5h8.5M6.5 12h6M6.5 16.5h3.5"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M17.4 4.2l.85 2.35 2.35.85-2.35.85-.85 2.35-.85-2.35-2.35-.85 2.35-.85.85-2.35z"
            fill="white"
          />
        </svg>
      </span>
      <span className="text-[16px] font-semibold tracking-[-0.02em] text-slate-900">
        Briefly<span className="text-violet-700"> AI</span>
      </span>
    </div>
  );
}

export function BriefDocument({
  project,
  brief,
}: {
  project: Project;
  brief: Brief;
}) {
  const { content, audit } = brief;
  const auditMeta = AUDIT_STATUS_META[brief.auditStatus];
  const auditPassed = brief.auditStatus === "pass";
  const auditBlocked = brief.auditStatus === "blocked";

  const auditWrap = auditPassed
    ? "border-emerald-200 bg-emerald-50/80"
    : auditBlocked
      ? "border-rose-200 bg-rose-50/80"
      : "border-amber-200 bg-amber-50/80";
  const auditTitle = auditPassed
    ? "text-emerald-950"
    : auditBlocked
      ? "text-rose-950"
      : "text-amber-950";
  const auditText = auditPassed
    ? "text-emerald-900/75"
    : auditBlocked
      ? "text-rose-900/75"
      : "text-amber-900/80";
  const AuditIcon = auditPassed ? CheckCircle2 : AlertTriangle;

  const auditParts: string[] = [];
  if (audit.pendingApprovals > 0) {
    auditParts.push(
      `${audit.pendingApprovals} pending requirement decision${audit.pendingApprovals === 1 ? "" : "s"}`,
    );
  }
  if (audit.unapprovedAssumptions > 0) {
    auditParts.push(
      `${audit.unapprovedAssumptions} unapproved assumption${audit.unapprovedAssumptions === 1 ? "" : "s"}`,
    );
  }
  if (audit.unresolvedHighPriorityQuestions > 0) {
    auditParts.push(
      `${audit.unresolvedHighPriorityQuestions} open high-priority question${audit.unresolvedHighPriorityQuestions === 1 ? "" : "s"}`,
    );
  }
  if (audit.unresolvedQuestions > audit.unresolvedHighPriorityQuestions) {
    const lower = audit.unresolvedQuestions - audit.unresolvedHighPriorityQuestions;
    auditParts.push(`${lower} other unresolved question${lower === 1 ? "" : "s"}`);
  }
  if (audit.missingSections.length > 0) {
    auditParts.push(
      `${audit.missingSections.length} missing section${audit.missingSections.length === 1 ? "" : "s"}`,
    );
  }

  const auditBody = auditPassed
    ? "Every active requirement is approved and no clarifying question is open. Generation is still not approval: the client signs off separately."
    : auditBlocked
      ? "No active functional requirements were found, so this brief cannot be shared. Complete the analysis and review before regenerating."
      : `Generated from the current project state with open items: ${auditParts.join(", ") || "review notes attached"}. Open items are labelled below and must not be presented as agreed scope.`;

  return (
    <article
      data-print-root
      className="brief-paper mx-auto w-full max-w-[920px] overflow-hidden rounded-2xl bg-[#fcfbf8] text-slate-900 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.85)] ring-1 ring-black/10"
    >
      {/* Cover / header */}
      <header className="border-b border-slate-200 bg-[#fcfbf8] px-6 pb-8 pt-8 sm:px-10 sm:pb-10 sm:pt-10 lg:px-14">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <DocLogo />
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-500">
              Project brief
            </p>
            <p className="mt-1 font-mono text-[11px] text-violet-700">
              Version {brief.version}
            </p>
          </div>
        </div>

        <div className="mt-10 max-w-3xl sm:mt-12">
          <div className="flex flex-wrap items-center gap-2">
            <DocBadge tone={auditMeta.tone}>{auditMeta.label}</DocBadge>
            <DocBadge tone="violet">Draft for client review</DocBadge>
          </div>
          <h1 className="mt-4 text-pretty font-serif text-[2rem] font-semibold leading-[1.12] tracking-[-0.02em] text-slate-950 sm:text-[2.5rem]">
            {project.title}
          </h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-7 text-slate-600">
            {project.description}
          </p>
        </div>

        <dl className="mt-9 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-slate-200 pt-6 sm:grid-cols-4">
          <div>
            <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Industry
            </dt>
            <dd className="mt-1.5 text-[12.5px] font-medium leading-5 text-slate-900">
              {project.industry}
            </dd>
          </div>
          <div>
            <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Generated
            </dt>
            <dd className="mt-1.5 text-[12.5px] font-medium leading-5 text-slate-900">
              {formatLongDate(brief.createdAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Requirements
            </dt>
            <dd className="mt-1.5 text-[12.5px] font-medium leading-5 text-slate-900">
              {content.scope.length} active
            </dd>
          </div>
          <div>
            <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Audit status
            </dt>
            <dd className="mt-1.5">
              <DocBadge tone={auditMeta.tone}>{auditMeta.label}</DocBadge>
            </dd>
          </div>
        </dl>

        <div className={cn("mt-8 rounded-xl border p-4 sm:p-5", auditWrap)}>
          <div className="flex items-start gap-3">
            <AuditIcon
              className={cn(
                "mt-0.5 size-[18px] shrink-0",
                auditPassed
                  ? "text-emerald-600"
                  : auditBlocked
                    ? "text-rose-600"
                    : "text-amber-600",
              )}
              aria-hidden
            />
            <div className="min-w-0">
              <p className={cn("text-[13px] font-semibold", auditTitle)}>
                {auditPassed
                  ? "Audit passed — ready for client sign-off"
                  : auditBlocked
                    ? "Blocked — core scope is missing"
                    : "Draft — needs review before sharing"}
              </p>
              <p className={cn("mt-1.5 text-[12px] leading-6", auditText)}>{auditBody}</p>
              {!auditPassed && auditParts.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {audit.pendingApprovals > 0 ? (
                    <DocBadge tone="amber">{audit.pendingApprovals} pending approvals</DocBadge>
                  ) : null}
                  {audit.unapprovedAssumptions > 0 ? (
                    <DocBadge tone="amber">
                      {audit.unapprovedAssumptions} unapproved assumptions
                    </DocBadge>
                  ) : null}
                  {audit.unresolvedHighPriorityQuestions > 0 ? (
                    <DocBadge tone="rose">
                      {audit.unresolvedHighPriorityQuestions} high-priority questions open
                    </DocBadge>
                  ) : null}
                  {audit.unresolvedQuestions > 0 ? (
                    <DocBadge tone="slate">
                      {audit.unresolvedQuestions} unresolved questions
                    </DocBadge>
                  ) : null}
                  {audit.missingSections.length > 0 ? (
                    <DocBadge tone="rose">
                      {audit.missingSections.length} missing sections
                    </DocBadge>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="space-y-10 px-6 py-9 sm:px-10 sm:py-11 lg:px-14">
        <PaperSection number="01" title="Project overview">
          <p className="max-w-3xl text-[13.5px] leading-7 text-slate-700">
            {content.executiveSummary}
          </p>
          <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <Quote className="size-3.5 text-violet-600" aria-hidden />
              Initial idea — source text
            </div>
            <p className="mt-3 font-serif text-[15px] leading-7 text-slate-700">
              “{project.initialIdea}”
            </p>
          </div>
        </PaperSection>

        <PaperSection number="02" title="Business objective">
          <p className="max-w-3xl text-[13.5px] leading-7 text-slate-700">
            {content.businessObjective}
          </p>
        </PaperSection>

        <PaperSection number="03" title="Problem statement">
          <p className="max-w-3xl text-[13.5px] leading-7 text-slate-700">
            {content.problemStatement}
          </p>
        </PaperSection>

        <PaperSection number="04" title="Target users">
          <ul className="space-y-3">
            {content.targetUsers.map((user) => (
              <li key={user} className="flex items-start gap-3 text-[13.5px] leading-6 text-slate-700">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-100">
                  <UserRound className="size-3" aria-hidden />
                </span>
                {user}
              </li>
            ))}
          </ul>
        </PaperSection>

        <PaperSection
          number="05"
          title="Project scope"
          description="Active requirements currently included in the brief. Rejected items are excluded and listed in the next section."
        >
          <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {content.scope.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-slate-700">
                <Check className="mt-1 size-3.5 shrink-0 text-emerald-600" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </PaperSection>

        <PaperSection number="06" title="Out-of-scope items">
          <ul className="space-y-2.5">
            {content.outOfScope.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-slate-700">
                <X className="mt-1 size-3.5 shrink-0 text-rose-500" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </PaperSection>

        <PaperSection
          number="07"
          title="Functional requirements"
          description="Classification and approval are shown separately. An assumption or unclear item is never presented as confirmed scope."
        >
          <RequirementTable
            requirements={content.functionalRequirements}
            emptyText="No functional requirements are currently in scope."
          />
        </PaperSection>

        <PaperSection
          number="08"
          title="Non-functional requirements"
          description="Quality, usability, security, performance, and business rules from the reviewed requirement set."
        >
          <RequirementTable
            requirements={content.nonFunctionalRequirements}
            emptyText="No non-functional requirements are currently in scope."
          />
        </PaperSection>

        <PaperSection number="09" title="Technical constraints">
          {content.technicalConstraints.length > 0 ? (
            <ul className="space-y-2.5">
              {content.technicalConstraints.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-slate-700">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-violet-500" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>No technical constraints were recorded for this brief.</EmptyNote>
          )}
        </PaperSection>

        <PaperSection number="10" title="Dependencies">
          {content.dependencies.length > 0 ? (
            <ul className="space-y-2.5">
              {content.dependencies.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] leading-6 text-slate-700">
                  <Link2 className="mt-1 size-3.5 shrink-0 text-sky-600" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyNote>No external dependencies were recorded for this brief.</EmptyNote>
          )}
        </PaperSection>

        <PaperSection number="11" title="Acceptance criteria">
          <ol className="space-y-3">
            {content.acceptanceCriteria.map((criterion, index) => (
              <li key={criterion} className="flex items-start gap-3 text-[13.5px] leading-6 text-slate-700">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[9.5px] font-semibold text-white">
                  {index + 1}
                </span>
                {criterion}
              </li>
            ))}
          </ol>
        </PaperSection>

        <PaperSection
          number="12"
          title="Risks"
          description="Risks, gaps, ambiguities, contradictions, and dependencies from the analysis. Open items remain flagged."
        >
          {content.risks.length > 0 ? (
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full min-w-[700px] border-collapse text-left align-top">
                <thead>
                  <tr className="border-b border-slate-300 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <th className="py-2 pr-4 font-semibold">Risk or gap</th>
                    <th className="w-[92px] py-2 pr-3 font-semibold">Severity</th>
                    <th className="w-[92px] py-2 pr-3 font-semibold">Status</th>
                    <th className="w-[38%] py-2 font-semibold">Suggested resolution</th>
                  </tr>
                </thead>
                <tbody>
                  {content.risks.map((risk) => {
                    const severity = SEVERITY_META[risk.severity];
                    const kind = GAP_KIND_META[risk.kind];
                    const open = risk.status === "open";
                    return (
                      <tr
                        key={risk.id}
                        className="brief-row border-b border-slate-200/80 align-top last:border-b-0"
                      >
                        <td className="py-3.5 pr-4 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <DocBadge tone={kind.tone}>{kind.label}</DocBadge>
                          </div>
                          <p className="mt-1.5 text-[12.5px] font-semibold leading-5 text-slate-900">
                            {risk.title}
                          </p>
                          <p className="mt-1 text-[12px] leading-5 text-slate-600">
                            {risk.description}
                          </p>
                        </td>
                        <td className="py-3.5 pr-3 align-top">
                          <DocBadge tone={severity.tone}>{severity.label}</DocBadge>
                        </td>
                        <td className="py-3.5 pr-3 align-top">
                          <DocBadge tone={open ? "amber" : "green"}>
                            {open ? "Open" : "Addressed"}
                          </DocBadge>
                        </td>
                        <td className="py-3.5 align-top text-[12px] leading-5 text-slate-600">
                          {risk.mitigation}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyNote>No risks or gaps were recorded when this brief was generated.</EmptyNote>
          )}
        </PaperSection>

        <PaperSection
          number="13"
          title="Assumptions"
          description="AI suggestions and assumptions remain labelled. Approval for scope does not turn an assumption into a confirmed client statement."
        >
          {content.assumptions.length > 0 ? (
            <div className="space-y-3">
              {content.assumptions.map((assumption) => (
                <div
                  key={assumption.code}
                  className="brief-row rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] font-medium text-violet-700">
                      {assumption.code}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <DocBadge tone="violet">Assumption</DocBadge>
                      <DocBadge tone={assumption.approved ? "green" : "amber"}>
                        {assumption.approved ? "Approved for scope by client" : "Not confirmed"}
                      </DocBadge>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[13px] leading-6 text-slate-800">
                    {assumption.text}
                  </p>
                  <p className="mt-2 flex items-start gap-1.5 text-[11px] italic leading-5 text-slate-500">
                    <Quote className="mt-0.5 size-3 shrink-0 text-slate-400" aria-hidden />
                    <span>Evidence: “{assumption.evidence}”</span>
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyNote>
              No assumptions remain in the active scope. Each AI suggestion was either
              confirmed by evidence, approved, or rejected during review.
            </EmptyNote>
          )}
        </PaperSection>

        <PaperSection
          number="14"
          title="Unresolved questions"
          description="Questions that had no accepted answer when this brief was generated. They stay open in the project."
        >
          {content.unresolvedQuestions.length > 0 ? (
            <div className="space-y-3">
              {content.unresolvedQuestions.map((question) => {
                const priority = PRIORITY_META[question.priority];
                const status = QUESTION_STATUS_META[question.status];
                return (
                  <div
                    key={question.id}
                    className="brief-row rounded-xl border border-amber-200/70 bg-amber-50/40 p-4"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      <DocBadge tone={priority.tone}>{priority.label} priority</DocBadge>
                      <DocBadge tone={status.tone}>{status.label}</DocBadge>
                    </div>
                    <p className="mt-2.5 text-[13px] font-semibold leading-6 text-slate-900">
                      {question.question}
                    </p>
                    <p className="mt-1 text-[12px] leading-5 text-slate-600">
                      <span className="font-medium text-slate-700">Why it matters:</span>{" "}
                      {question.reason}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
              <p className="text-[12.5px] leading-6 text-emerald-900/80">
                No unresolved questions at generation time. Every clarifying question had an
                accepted answer.
              </p>
            </div>
          )}
        </PaperSection>

        {!auditPassed && audit.recommendations.length > 0 ? (
          <section className="brief-section rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              <FileText className="size-3.5 text-violet-600" aria-hidden />
              Audit recommendations
            </div>
            <ul className="mt-3.5 space-y-2.5">
              {audit.recommendations.map((recommendation) => (
                <li key={recommendation} className="flex items-start gap-2.5 text-[12.5px] leading-6 text-slate-700">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-violet-500" aria-hidden />
                  {recommendation}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50/70 px-6 py-6 sm:px-10 lg:px-14">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <p className="max-w-2xl text-[11px] leading-5 text-slate-500">
            <span className="font-semibold text-slate-700">Traceability note:</span> every
            requirement in this brief is linked to its source evidence. Classification and
            approval are shown separately. This document was generated from the project
            record and is not automatically approved.
          </p>
          <div className="shrink-0 text-left sm:text-right">
            <p className="text-[10.5px] font-medium text-slate-600">
              Briefly AI · Project brief v{brief.version}
            </p>
            <p className="mt-1 text-[10.5px] text-slate-500">
              {formatDate(brief.createdAt)} · {formatDate(audit.checkedAt)}
            </p>
          </div>
        </div>
      </footer>
    </article>
  );
}
