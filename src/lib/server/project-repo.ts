import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "@/lib/server/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  ActivityEvent,
  AdminProjectDetail,
  AdminProjectSummary,
  AnalysisContext,
  AnswerStatus,
  AnswerType,
  ApprovalStatus,
  AuditEvent,
  AuditStatus,
  Brief,
  BriefAudit,
  BriefContent,
  DeveloperClarification,
  DeveloperNote,
  GapItem,
  GapKind,
  Priority,
  Project,
  ProjectMember,
  ProjectMemberRole,
  ProjectStatus,
  ProjectSubmission,
  Question,
  QuestionStatus,
  Requirement,
  RequirementCategory,
  RequirementStatus,
  Severity,
  SourceType,
  UserRole,
  ValidationStatus,
} from "@/types";
import type { Profile } from "@/lib/server/api";

export interface ProjectRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  industry: string;
  initial_idea: string;
  status: ProjectStatus;
  business_domain: string | null;
  target_audience: string | null;
  expected_outcome: string | null;
  budget: string | null;
  timeline: string | null;
  constraints: string | null;
  analysis_context: AnalysisContext | null;
  submitted_at: string | null;
  submitted_brief_id: string | null;
  submitted_brief_version: number | null;
  assigned_developer_id: string | null;
  assigned_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RequirementRow {
  id: string;
  project_id: string;
  code: string;
  title: string;
  description: string;
  category: RequirementCategory;
  status: RequirementStatus;
  evidence: string | null;
  source_type: SourceType;
  approval_status: ApprovalStatus;
  priority: Priority;
  confidence: number | string | null;
  created_at: string;
  updated_at: string;
}

interface QuestionRow {
  id: string;
  project_id: string;
  requirement_id: string | null;
  question: string;
  reason: string | null;
  priority: Priority;
  answer_type: AnswerType;
  options: string[] | null;
  status: QuestionStatus;
  answered_at: string | null;
  created_at: string;
  updated_at: string;
}

interface AnswerRow {
  id: string;
  question_id: string;
  answer: string | null;
  answer_status: AnswerStatus;
  validation_status: ValidationStatus;
  validation_notes: string | null;
  created_at: string;
}

interface GapRow {
  id: string;
  project_id: string;
  kind: GapKind;
  title: string;
  description: string;
  severity: Severity;
  impact: string;
  resolution: string;
  requirement_ids: string[] | null;
  status: "open" | "resolved";
}

interface BriefRow {
  id: string;
  project_id: string;
  version: number;
  content: BriefContent;
  audit_status: AuditStatus;
  audit_report: BriefAudit;
  created_by: string | null;
  created_at: string;
}

interface AuditRow {
  id: string;
  project_id: string | null;
  actor_id: string | null;
  actor_role: string | null;
  event_type: string;
  title: string;
  detail: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

interface SubmissionRow {
  id: string;
  project_id: string;
  submitted_by: string;
  submitted_by_name: string | null;
  brief_id: string;
  brief_version: number;
  checklist: ProjectSubmission["checklist"] | null;
  decision: "accepted" | "rejected" | null;
  decision_reason: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

interface ClarificationRow {
  id: string;
  project_id: string;
  requested_by: string;
  requested_by_name: string | null;
  subject: string;
  message: string;
  status: "open" | "responded" | "closed";
  created_at: string;
  responded_at: string | null;
}

interface ClarificationResponseRow {
  id: string;
  request_id: string;
  project_id: string;
  responded_by: string;
  responded_by_name: string | null;
  message: string;
  created_at: string;
}

interface MemberRow {
  id: string;
  project_id: string;
  user_id: string;
  role: ProjectMemberRole;
  created_at: string;
}

interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  created_at?: string;
}

interface NoteRow {
  id: string;
  project_id: string;
  author_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectAccess {
  row: ProjectRow;
  projectRole: ProjectMemberRole | null;
  isDeveloper: boolean;
  isAdmin: boolean;
}

/**
 * Loads a project through the session client (RLS applies) and also checks
 * membership explicitly so a missing record and a forbidden record both give
 * a non-revealing 404/403 response.
 */
export async function getProjectAccess(
  supabase: SupabaseClient,
  projectId: string,
  profile: Profile,
): Promise<ProjectAccess | null> {
  const { data: row, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();
  if (error) {
    throw new ApiError(500, "INTERNAL_ERROR", "The project could not be loaded.");
  }
  if (!row) return null;

  const { data: membership } = await supabase
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", profile.id)
    .maybeSingle();

  const projectRole = (membership?.role as ProjectMemberRole | undefined) ?? null;
  const isDeveloper = profile.role === "developer" || profile.role === "admin";
  const isAdmin = profile.role === "admin";

  if (!projectRole && !isDeveloper) return null;

  return { row: row as ProjectRow, projectRole, isDeveloper, isAdmin };
}

export async function requireProjectAccess(
  supabase: SupabaseClient,
  projectId: string,
  profile: Profile,
): Promise<ProjectAccess> {
  const access = await getProjectAccess(supabase, projectId, profile);
  if (!access) {
    // Do not reveal whether the project exists to a user without access.
    throw new ApiError(404, "NOT_FOUND", "Project not found.");
  }
  return access;
}

export const CONTENT_EDITABLE_STATUSES: ProjectStatus[] = [
  "draft",
  "clarification_required",
  "awaiting_client_review",
  "ready_for_submission",
  "developer_clarification_required",
  "rejected",
];

export function assertCanEdit(access: ProjectAccess): void {
  if (access.isDeveloper && !access.projectRole) {
    throw new ApiError(403, "FORBIDDEN", "Developers can review this project but cannot change client content.");
  }
  if (access.projectRole !== "owner" && access.projectRole !== "editor") {
    throw new ApiError(403, "FORBIDDEN", "You have read-only access to this project.");
  }
  if (!CONTENT_EDITABLE_STATUSES.includes(access.row.status)) {
    throw new ApiError(
      409,
      "CONFLICT",
      "This project is frozen while it is under developer review.",
    );
  }
}

export function assertOwner(access: ProjectAccess): void {
  if (access.projectRole !== "owner" && !access.isAdmin) {
    throw new ApiError(403, "FORBIDDEN", "Only the project owner can do that.");
  }
}

export function assertClientSide(access: ProjectAccess): void {
  if (!access.projectRole) {
    throw new ApiError(403, "FORBIDDEN", "Only project members can do that.");
  }
}

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------

function mapRequirement(row: RequirementRow): Requirement {
  return {
    id: row.id,
    projectId: row.project_id,
    code: row.code,
    title: row.title,
    description: row.description,
    category: row.category,
    status: row.status,
    evidence: row.evidence ?? "",
    sourceType: row.source_type,
    approvalStatus: row.approval_status,
    priority: row.priority,
    confidence: row.confidence === null ? null : Number(row.confidence),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapQuestion(row: QuestionRow, answers: AnswerRow[]): Question {
  const latest = answers
    .filter((answer) => answer.question_id === row.id)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .at(-1);
  return {
    id: row.id,
    projectId: row.project_id,
    requirementId: row.requirement_id,
    question: row.question,
    reason: row.reason ?? "",
    priority: row.priority,
    answerType: row.answer_type,
    options: row.options ?? [],
    status: row.status,
    answer: latest?.answer ?? null,
    answerStatus: latest?.answer_status ?? null,
    validationStatus: latest?.validation_status ?? null,
    validationNotes: latest?.validation_notes ?? null,
    answeredAt: row.answered_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapGap(row: GapRow): GapItem {
  return {
    id: row.id,
    projectId: row.project_id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    severity: row.severity,
    impact: row.impact,
    resolution: row.resolution,
    requirementIds: row.requirement_ids ?? [],
    status: row.status,
  };
}

function mapBrief(row: BriefRow): Brief {
  return {
    id: row.id,
    projectId: row.project_id,
    version: row.version,
    content: row.content,
    auditStatus: row.audit_status,
    audit: row.audit_report,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}

function mapSubmission(row: SubmissionRow): ProjectSubmission {
  return {
    id: row.id,
    projectId: row.project_id,
    submittedBy: row.submitted_by,
    submittedByName: row.submitted_by_name,
    briefId: row.brief_id,
    briefVersion: row.brief_version,
    checklist: row.checklist ?? {},
    decision: row.decision,
    decisionReason: row.decision_reason,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
  };
}

function mapClarification(
  row: ClarificationRow,
  responses: ClarificationResponseRow[],
): DeveloperClarification {
  return {
    id: row.id,
    projectId: row.project_id,
    requestedBy: row.requested_by,
    requestedByName: row.requested_by_name,
    subject: row.subject,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    responses: responses
      .filter((response) => response.request_id === row.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map((response) => ({
        id: response.id,
        message: response.message,
        respondedBy: response.responded_by,
        respondedByName: response.responded_by_name,
        createdAt: response.created_at,
      })),
  };
}

export function mapAuditEvent(row: AuditRow, profileNames?: Map<string, string>): AuditEvent {
  return {
    id: row.id,
    projectId: row.project_id,
    actorId: row.actor_id,
    actorName: row.actor_id ? (profileNames?.get(row.actor_id) ?? null) : null,
    actorRole: row.actor_role,
    eventType: row.event_type,
    title: row.title,
    detail: row.detail,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
  };
}

function auditToActivity(event: AuditEvent): ActivityEvent {
  return {
    id: event.id,
    projectId: event.projectId ?? "",
    type: event.eventType,
    title: event.title,
    detail:
      event.eventType === "status_changed"
        ? event.detail.replace(/_/g, " ").replace(" → ", " to ")
        : event.detail,
    createdAt: event.createdAt,
    actorName: event.actorName ?? null,
  };
}

// ---------------------------------------------------------------------------
// Loaders
// ---------------------------------------------------------------------------

export async function loadProjectsByIds(
  supabase: SupabaseClient,
  projectIds: string[],
  profileNames?: Map<string, string>,
): Promise<Project[]> {
  if (projectIds.length === 0) return [];

  const [
    requirementsRes,
    questionsRes,
    gapsRes,
    briefsRes,
    auditRes,
    submissionsRes,
    clarificationsRes,
    projectMembersRes,
  ] = await Promise.all([
    supabase.from("requirements").select("*").in("project_id", projectIds).order("code"),
    supabase.from("questions").select("*").in("project_id", projectIds).order("created_at"),
    supabase.from("project_gaps").select("*").in("project_id", projectIds).order("created_at"),
    supabase.from("briefs").select("*").in("project_id", projectIds).order("version", { ascending: false }),
    supabase.from("audit_events").select("*").in("project_id", projectIds).order("created_at", { ascending: false }).limit(500),
    supabase.from("project_submissions").select("*").in("project_id", projectIds).order("created_at", { ascending: false }),
    supabase.from("developer_clarification_requests").select("*").in("project_id", projectIds).order("created_at", { ascending: false }),
    supabase
      .from("project_members")
      .select("project_id, user_id, role")
      .in("project_id", projectIds)
      .eq("role", "owner"),
  ]);

  const childResults: Array<[string, { error: { message?: string; code?: string } | null }]> = [
    ["requirements", requirementsRes],
    ["questions", questionsRes],
    ["project_gaps", gapsRes],
    ["briefs", briefsRes],
    ["audit_events", auditRes],
    ["project_submissions", submissionsRes],
    ["developer_clarification_requests", clarificationsRes],
    ["project_members", projectMembersRes],
  ];
  for (const [table, result] of childResults) {
    if (result.error) {
      console.error(
        JSON.stringify({
          scope: "api",
          context: `projects.load.${table}`,
          code: result.error.code,
          error: (result.error.message ?? "").slice(0, 200),
        }),
      );
      throw new ApiError(500, "INTERNAL_ERROR", "The project data could not be loaded.");
    }
  }

  const questionRows = (questionsRes.data ?? []) as QuestionRow[];
  const questionIds = questionRows.map((question) => question.id);

  const [answersRes, responsesRes] = await Promise.all([
    questionIds.length > 0
      ? supabase.from("answers").select("*").in("question_id", questionIds).order("created_at")
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("clarification_responses")
      .select("*")
      .in("project_id", projectIds)
      .order("created_at"),
  ]);
  if (answersRes.error || responsesRes.error) {
    const failure = answersRes.error
      ? { table: "answers", error: answersRes.error }
      : { table: "clarification_responses", error: responsesRes.error };
    console.error(
      JSON.stringify({
        scope: "api",
        context: `projects.load.${failure.table}`,
        code: failure.error?.code,
        error: (failure.error?.message ?? "").slice(0, 200),
      }),
    );
    throw new ApiError(500, "INTERNAL_ERROR", "The project data could not be loaded.");
  }

  const requirementRows = (requirementsRes.data ?? []) as RequirementRow[];
  const gapRows = (gapsRes.data ?? []) as GapRow[];
  const briefRows = (briefsRes.data ?? []) as BriefRow[];
  const auditRows = (auditRes.data ?? []) as AuditRow[];
  const submissionRows = (submissionsRes.data ?? []) as SubmissionRow[];
  const clarificationRows = (clarificationsRes.data ?? []) as ClarificationRow[];
  const memberRows = (projectMembersRes.data ?? []) as Array<{ project_id: string; user_id: string; role: ProjectMemberRole }>;
  const answers = (answersRes.data ?? []) as AnswerRow[];
  const responses = (responsesRes.data ?? []) as ClarificationResponseRow[];

  const projectRows = await supabase
    .from("projects")
    .select("*")
    .in("id", projectIds)
    .order("updated_at", { ascending: false });
  if (projectRows.error) {
    console.error(
      JSON.stringify({
        scope: "api",
        context: "projects.load.projects",
        code: projectRows.error.code,
        error: (projectRows.error.message ?? "").slice(0, 200),
      }),
    );
    throw new ApiError(500, "INTERNAL_ERROR", "The project data could not be loaded.");
  }

  return ((projectRows.data ?? []) as ProjectRow[]).map((row) => {
    const owner = memberRows.find((member) => member.project_id === row.id);
    const submissions = submissionRows.filter((item) => item.project_id === row.id);
    const latestSubmission = submissions[0] ?? null;
    const clarifications = clarificationRows.filter((item) => item.project_id === row.id);
    const project: Project = {
      id: row.id,
      title: row.title,
      description: row.description,
      industry: row.industry,
      initialIdea: row.initial_idea,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      businessDomain: row.business_domain,
      targetAudience: row.target_audience,
      expectedOutcome: row.expected_outcome,
      budget: row.budget,
      timeline: row.timeline,
      constraints: row.constraints,
      analysisContext: row.analysis_context ?? undefined,
      requirements: requirementRows
        .filter((item) => item.project_id === row.id)
        .map(mapRequirement),
      questions: questionRows
        .filter((item) => item.project_id === row.id)
        .map((question) => mapQuestion(question, answers)),
      gaps: gapRows.filter((item) => item.project_id === row.id).map(mapGap),
      briefs: briefRows.filter((item) => item.project_id === row.id).map(mapBrief),
      activity: auditRows
        .filter((item) => item.project_id === row.id)
        .map((item) => auditToActivity(mapAuditEvent(item, profileNames))),
      submittedAt: row.submitted_at,
      submittedBriefVersion: row.submitted_brief_version,
      submission: latestSubmission ? mapSubmission(latestSubmission) : null,
      clarifications: clarifications.map((item) => mapClarification(item, responses)),
      assignedDeveloperId: row.assigned_developer_id,
      assignedDeveloperName: row.assigned_developer_id
        ? (profileNames?.get(row.assigned_developer_id) ?? null)
        : null,
      assignedAt: row.assigned_at,
      ownerName: owner ? (profileNames?.get(owner.user_id) ?? null) : null,
      ownerEmail: null,
    };
    return project;
  });
}

export async function loadProject(
  supabase: SupabaseClient,
  projectId: string,
  profileNames?: Map<string, string>,
): Promise<Project | null> {
  const projects = await loadProjectsByIds(supabase, [projectId], profileNames);
  const project = projects[0] ?? null;
  if (project?.assignedDeveloperId && !project.assignedDeveloperName) {
    // The caller could read the project, so they may know who builds it. Other
    // profiles stay private to them, so only the name is read on their behalf.
    try {
      const { data } = await createSupabaseAdminClient()
        .from("profiles")
        .select("full_name")
        .eq("id", project.assignedDeveloperId)
        .maybeSingle();
      project.assignedDeveloperName = data?.full_name || null;
    } catch {
      // Without a service key the page simply leaves the name out.
    }
  }
  return project;
}

export async function loadProfileNames(
  supabase: SupabaseClient,
  ids: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(ids.filter((id): id is string => Boolean(id))));
  const map = new Map<string, string>();
  if (uniqueIds.length === 0) return map;
  const { data } = await supabase.from("profiles").select("id, full_name, email").in("id", uniqueIds);
  for (const row of (data ?? []) as Array<{ id: string; full_name: string; email: string }>) {
    map.set(row.id, row.full_name || row.email || "User");
  }
  return map;
}

export async function loadAdminSummaries(
  supabase: SupabaseClient,
  profile: Profile,
): Promise<AdminProjectSummary[]> {
  const { data: projectData, error } = await supabase
    .from("projects")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw new ApiError(500, "INTERNAL_ERROR", "Projects could not be loaded.");
  const rows = (projectData ?? []) as ProjectRow[];
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.id);
  const [briefsRes, submissionsRes, clarificationsRes, membersRes, profilesRes] = await Promise.all([
    supabase.from("briefs").select("project_id, version").in("project_id", ids).order("version", { ascending: false }),
    supabase.from("project_submissions").select("*").in("project_id", ids).order("created_at", { ascending: false }),
    supabase.from("developer_clarification_requests").select("project_id, status").in("project_id", ids),
    supabase.from("project_members").select("project_id, user_id, role").in("project_id", ids).eq("role", "owner"),
    supabase.from("profiles").select("id, full_name, email"),
  ]);
  void profile;
  const briefRows = (briefsRes.data ?? []) as Array<{ project_id: string; version: number }>;
  const submissionRows = (submissionsRes.data ?? []) as SubmissionRow[];
  const clarificationRows = (clarificationsRes.data ?? []) as Array<{ project_id: string; status: string }>;
  const memberRows = (membersRes.data ?? []) as Array<{ project_id: string; user_id: string; role: ProjectMemberRole }>;
  const profileMap = new Map(
    ((profilesRes.data ?? []) as ProfileRow[]).map((row) => [row.id, row]),
  );

  return rows.map((row) => {
    const owner = memberRows.find((member) => member.project_id === row.id);
    const ownerProfile = owner ? profileMap.get(owner.user_id) : undefined;
    const latestSubmission = submissionRows.find((item) => item.project_id === row.id);
    const latestBrief = briefRows.find((item) => item.project_id === row.id);
    const developer = row.assigned_developer_id
      ? profileMap.get(row.assigned_developer_id)
      : undefined;
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      industry: row.industry,
      status: row.status,
      ownerName: ownerProfile ? ownerProfile.full_name || "Guest user" : "Unknown client",
      ownerEmail: ownerProfile?.email ?? "",
      assignedDeveloperId: row.assigned_developer_id,
      assignedDeveloperName: developer?.full_name ?? null,
      submittedAt: row.submitted_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      briefVersion: latestBrief?.version ?? null,
      openClarifications: clarificationRows.filter(
        (item) => item.project_id === row.id && item.status === "open",
      ).length,
      latestDecision: latestSubmission?.decision ?? null,
    };
  });
}

export async function loadAdminDetail(
  supabase: SupabaseClient,
  projectId: string,
): Promise<AdminProjectDetail | null> {
  const { data: projectData, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new ApiError(500, "INTERNAL_ERROR", "The project could not be loaded.");
  if (!projectData) return null;
  const row = projectData as ProjectRow;

  const [
    submissionsRes,
    clarificationsRes,
    notesRes,
    auditRes,
    membersRes,
    ownerProfileRes,
    developerProfileRes,
  ] = await Promise.all([
    supabase.from("project_submissions").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("developer_clarification_requests").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("developer_notes").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("audit_events").select("*").eq("project_id", projectId).order("created_at", { ascending: false }).limit(300),
    supabase.from("project_members").select("*").eq("project_id", projectId),
    supabase.from("profiles").select("id, full_name, email, role, created_at").eq("id", row.user_id).maybeSingle(),
    row.assigned_developer_id
      ? supabase.from("profiles").select("id, full_name, email").eq("id", row.assigned_developer_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const memberRows = (membersRes.data ?? []) as MemberRow[];
  const noteRows = (notesRes.data ?? []) as NoteRow[];
  const auditRows = (auditRes.data ?? []) as AuditRow[];
  const clarificationRows = (clarificationsRes.data ?? []) as ClarificationRow[];

  const nameIds = new Set<string>();
  memberRows.forEach((member) => nameIds.add(member.user_id));
  noteRows.forEach((note) => nameIds.add(note.author_id));
  if (row.assigned_developer_id) nameIds.add(row.assigned_developer_id);

  const names = new Map<string, string>();
  if (nameIds.size > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", Array.from(nameIds));
    for (const profileRow of (profiles ?? []) as Array<{ id: string; full_name: string; email: string }>) {
      names.set(profileRow.id, profileRow.full_name || profileRow.email || "User");
    }
  }

  const responsesRes = await supabase
    .from("clarification_responses")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at");
  const responses = (responsesRes.data ?? []) as ClarificationResponseRow[];

  const project = await loadProject(supabase, projectId, names);
  if (!project) return null;

  const ownerProfile = ownerProfileRes.data as ProfileRow | null;
  const developerProfile = developerProfileRes.data as { full_name?: string; email?: string } | null;
  const submissions = ((submissionsRes.data ?? []) as SubmissionRow[]).map(mapSubmission);
  const notes: DeveloperNote[] = noteRows.map((note) => ({
    id: note.id,
    projectId: note.project_id,
    authorId: note.author_id,
    authorName: names.get(note.author_id) ?? null,
    body: note.body,
    createdAt: note.created_at,
    updatedAt: note.updated_at,
  }));
  const audit = auditRows.map((auditRow) => mapAuditEvent(auditRow, names));
  const members: ProjectMember[] = memberRows.map((member) => ({
    id: member.id,
    projectId: member.project_id,
    userId: member.user_id,
    name: names.get(member.user_id) ?? "User",
    email: "",
    role: member.role,
    createdAt: member.created_at,
  }));

  const summary: AdminProjectSummary = {
    id: row.id,
    title: row.title,
    description: row.description,
    industry: row.industry,
    status: row.status,
    ownerName: ownerProfile ? ownerProfile.full_name || "Guest user" : "Unknown client",
    ownerEmail: ownerProfile?.email ?? "",
    assignedDeveloperId: row.assigned_developer_id,
    assignedDeveloperName: developerProfile?.full_name ?? null,
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    briefVersion: project.briefs[0]?.version ?? null,
    openClarifications: clarificationRows.filter((item) => item.status === "open").length,
    latestDecision: submissions.find((item) => item.decision)?.decision ?? null,
  };

  return {
    summary,
    project,
    client: {
      id: row.user_id,
      name: ownerProfile
        ? ownerProfile.full_name || "Guest user"
        : (project.ownerName ?? "Unknown client"),
      email: ownerProfile?.email ?? "",
      role: ownerProfile?.role ?? "client",
      createdAt: ownerProfile?.created_at,
    },
    submissions,
    clarifications: clarificationRows.map((item) => mapClarification(item, responses)),
    notes,
    audit,
    members,
  };
}

export async function loadMembers(
  supabase: SupabaseClient,
  projectId: string,
): Promise<ProjectMember[]> {
  const { data, error } = await supabase
    .from("project_members")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at");
  if (error) throw new ApiError(500, "INTERNAL_ERROR", "Project members could not be loaded.");
  const rows = (data ?? []) as MemberRow[];
  const names = await loadProfileNames(supabase, rows.map((row) => row.user_id));
  return rows.map((member) => ({
    id: member.id,
    projectId: member.project_id,
    userId: member.user_id,
    name: names.get(member.user_id) ?? "User",
    email: "",
    role: member.role,
    createdAt: member.created_at,
  }));
}
