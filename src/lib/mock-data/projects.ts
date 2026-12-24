import type {
  ActivityEvent,
  ActivityType,
  AnswerStatus,
  AnswerType,
  GapItem,
  GapKind,
  Priority,
  Project,
  Question,
  QuestionStatus,
  Requirement,
  Severity,
  ValidationStatus,
} from "@/types";
import { createSeedBrief } from "@/lib/mock-data/brief-builder";

type SeedRequirement = Omit<
  Requirement,
  "id" | "projectId" | "code" | "createdAt" | "updatedAt"
> & { updatedAt?: string };

function buildRequirements(
  prefix: string,
  projectId: string,
  createdAt: string,
  defaultUpdatedAt: string,
  rows: SeedRequirement[],
): Requirement[] {
  return rows.map((row, index) => ({
    ...row,
    id: `${prefix}-req-${String(index + 1).padStart(3, "0")}`,
    projectId,
    code: `REQ-${String(index + 1).padStart(3, "0")}`,
    createdAt,
    updatedAt: row.updatedAt ?? defaultUpdatedAt,
  }));
}

interface SeedQuestion {
  reqCode: string | null;
  question: string;
  reason: string;
  priority: Priority;
  answerType: AnswerType;
  options?: string[];
  status?: QuestionStatus;
  answer?: string | null;
  answerStatus?: AnswerStatus | null;
  validationStatus?: ValidationStatus | null;
  validationNotes?: string | null;
  answeredAt?: string | null;
  updatedAt?: string;
}

function buildQuestions(
  prefix: string,
  projectId: string,
  createdAt: string,
  defaultUpdatedAt: string,
  requirements: Requirement[],
  rows: SeedQuestion[],
): Question[] {
  const byCode = new Map(requirements.map((requirement) => [requirement.code, requirement.id]));
  return rows.map((row, index) => ({
    id: `${prefix}-q-${String(index + 1).padStart(3, "0")}`,
    projectId,
    requirementId: row.reqCode ? (byCode.get(row.reqCode) ?? null) : null,
    question: row.question,
    reason: row.reason,
    priority: row.priority,
    answerType: row.answerType,
    options: row.options ?? [],
    status: row.status ?? "open",
    answer: row.answer ?? null,
    answerStatus: row.answerStatus ?? null,
    validationStatus: row.validationStatus ?? null,
    validationNotes: row.validationNotes ?? null,
    answeredAt: row.answeredAt ?? null,
    createdAt,
    updatedAt: row.updatedAt ?? defaultUpdatedAt,
  }));
}

interface SeedGap {
  kind: GapKind;
  title: string;
  description: string;
  severity: Severity;
  impact: string;
  resolution: string;
  reqCodes: string[];
  status: "open" | "resolved";
}

function buildGaps(
  prefix: string,
  projectId: string,
  requirements: Requirement[],
  rows: SeedGap[],
): GapItem[] {
  const byCode = new Map(requirements.map((requirement) => [requirement.code, requirement.id]));
  return rows.map((row, index) => ({
    id: `${prefix}-gap-${String(index + 1).padStart(3, "0")}`,
    projectId,
    kind: row.kind,
    title: row.title,
    description: row.description,
    severity: row.severity,
    impact: row.impact,
    resolution: row.resolution,
    requirementIds: row.reqCodes
      .map((code) => byCode.get(code))
      .filter((value): value is string => Boolean(value)),
    status: row.status,
  }));
}

function buildActivity(
  prefix: string,
  projectId: string,
  rows: Array<{
    type: ActivityType;
    title: string;
    detail: string;
    createdAt: string;
  }>,
): ActivityEvent[] {
  return rows.map((row, index) => ({
    ...row,
    id: `${prefix}-act-${String(index + 1).padStart(3, "0")}`,
    projectId,
  }));
}

/* -------------------------------------------------------------------------- */
/* 1. Hearth & Crumb — Online Bakery                                          */
/* -------------------------------------------------------------------------- */

const bakeryId = "3f8a1c2e-7b4d-4e9a-9c1f-6a2b8d4e0f11";
const bakeryCreatedAt = "2026-12-08T09:30:00.000Z";
const bakeryUpdatedAt = "2026-12-16T15:10:00.000Z";

const bakeryRequirements = buildRequirements(
  "bakery",
  bakeryId,
  bakeryCreatedAt,
  bakeryUpdatedAt,
  [
    {
      title: "Public bakery website",
      description:
        "A public-facing website where customers can learn about the bakery and start a cake order.",
      category: "functional",
      status: "confirmed",
      evidence: "I want a website for my bakery",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Browse the cake range",
      description:
        "Customers can view the cakes available to order, with enough detail to choose confidently.",
      category: "functional",
      status: "confirmed",
      evidence: "customers can order cakes online.",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Place a cake order online",
      description:
        "Customers can choose a cake and submit an order request through the website.",
      category: "functional",
      status: "confirmed",
      evidence: "I want a website for my bakery where customers can order cakes online.",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Online payment method",
      description:
        "The idea mentions paying online, but the provider, payment timing, and fallback method are not defined.",
      category: "functional",
      status: "unclear",
      evidence:
        "I think customers should be able to pay online and either pick up their order or get it delivered.",
      sourceType: "initial_input",
      approvalStatus: "pending",
      priority: "high",
    },
    {
      title: "Pickup from the bakery",
      description:
        "Customers collect their cake order from the bakery. Delivery is not part of the first release.",
      category: "functional",
      status: "confirmed",
      evidence:
        "Pickup only. Pickup from the bakery only — we are not set up for delivery yet.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "high",
      updatedAt: "2026-12-15T10:15:00.000Z",
    },
    {
      title: "Guest checkout without an account",
      description:
        "Customers order as guests. A customer account and saved order history are not required for the first release.",
      category: "functional",
      status: "confirmed",
      evidence:
        "No — guests should be able to order without creating an account.",
      sourceType: "client_answer",
      approvalStatus: "pending",
      priority: "medium",
      updatedAt: "2026-12-15T10:31:00.000Z",
    },
    {
      title: "48-hour lead time for cake orders",
      description:
        "Cake orders need at least 48 hours notice. The bakery confirms each order by email within one business day.",
      category: "functional",
      status: "confirmed",
      evidence:
        "No — orders need at least 48 hours notice. We confirm by email within one business day.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "high",
      updatedAt: "2026-12-15T10:22:00.000Z",
    },
    {
      title: "Mobile-friendly ordering experience",
      description:
        "The idea does not state which devices, browsers, or accessibility standard customers will use.",
      category: "usability",
      status: "unclear",
      evidence: "No device or accessibility expectations were stated in the initial idea.",
      sourceType: "analyst",
      approvalStatus: "pending",
      priority: "medium",
    },
    {
      title: "Order cancellation and refund policy",
      description:
        "The idea does not say whether orders can be cancelled or changed, or how refunds are handled.",
      category: "business",
      status: "missing",
      evidence: "Not stated in the initial idea. Needed before checkout terms can be written.",
      sourceType: "analyst",
      approvalStatus: "pending",
      priority: "high",
    },
    {
      title: "Secure checkout and customer data handling",
      description:
        "Assumed: online payments need a secure checkout and a clear policy for the customer details collected.",
      category: "security",
      status: "assumption",
      evidence:
        "AI inference: the idea mentions online payment but no security, privacy, or data-retention rules.",
      sourceType: "ai_inference",
      approvalStatus: "pending",
      priority: "medium",
    },
  ],
);

const bakeryQuestions = buildQuestions(
  "bakery",
  bakeryId,
  bakeryCreatedAt,
  bakeryUpdatedAt,
  bakeryRequirements,
  [
    {
      reqCode: "REQ-004",
      question: "How should customers pay for a cake order?",
      reason:
        "Payment affects the checkout flow, confirmation messages, refunds, and security scope.",
      priority: "high",
      answerType: "single_choice",
      options: [
        "Online card payment at checkout",
        "Cash on pickup",
        "Both online card payment and cash on pickup",
      ],
    },
    {
      reqCode: "REQ-005",
      question: "Should customers collect their order, or do you want delivery?",
      reason:
        "Fulfilment changes checkout, staffing, and how the bakery promises an order.",
      priority: "high",
      answerType: "single_choice",
      options: ["Pickup only", "Local delivery only", "Both pickup and local delivery"],
      status: "answered",
      answer: "Pickup only. Pickup from the bakery only — we are not set up for delivery yet.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Clear decision. Delivery is excluded from the first release.",
      answeredAt: "2026-12-15T10:15:00.000Z",
    },
    {
      reqCode: "REQ-007",
      question: "Should customers be able to order cakes for same-day pickup?",
      reason:
        "Lead time sets the promise date, kitchen capacity, and the cut-off rule at checkout.",
      priority: "high",
      answerType: "single_choice",
      options: [
        "Yes — same-day orders should be available",
        "No — orders need at least 48 hours notice",
      ],
      status: "answered",
      answer: "No — orders need at least 48 hours notice. We confirm by email within one business day.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes:
        "Lead time confirmed at 48 hours. Confirmation is sent by email within one business day.",
      answeredAt: "2026-12-15T10:22:00.000Z",
    },
    {
      reqCode: "REQ-009",
      question: "What is your cancellation and refund policy for cake orders?",
      reason:
        "Without a policy, the checkout terms, refund handling, and payment setup are undefined.",
      priority: "high",
      answerType: "text",
    },
    {
      reqCode: "REQ-006",
      question: "Do returning customers need an account and order history?",
      reason:
        "Accounts add sign-in, privacy, and support work. The idea does not ask for them.",
      priority: "medium",
      answerType: "single_choice",
      options: [
        "Yes — returning customers need accounts and order history",
        "No — guests should be able to order without creating an account",
      ],
      status: "answered",
      answer: "No — guests should be able to order without creating an account.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes:
        "Guest checkout selected. Accounts and order history are out of scope for the first release.",
      answeredAt: "2026-12-15T10:31:00.000Z",
    },
    {
      reqCode: "REQ-008",
      question: "Which devices should the ordering experience be designed for first?",
      reason:
        "Device priorities shape layout decisions, testing effort, and performance targets.",
      priority: "medium",
      answerType: "single_choice",
      options: ["Mobile-first", "Desktop-first", "Both equally"],
    },
    {
      reqCode: "REQ-010",
      question: "What customer information do you need to collect for each order?",
      reason:
        "Collecting only the data the bakery needs keeps checkout short and reduces privacy obligations.",
      priority: "low",
      answerType: "text",
      status: "skipped",
      validationStatus: "undecided",
      validationNotes:
        "Skipped by the client. Treat customer data fields as unresolved before launch.",
      answeredAt: "2026-12-15T10:48:00.000Z",
    },
  ],
);

const bakeryGaps = buildGaps("bakery", bakeryId, bakeryRequirements, [
  {
    kind: "missing_information",
    title: "Refund and cancellation policy is undefined",
    description:
      "The idea does not state whether a cake order can be cancelled or changed, or how refunds are handled. Checkout terms cannot be written without this decision.",
    severity: "high",
    impact: "Payment setup, checkout copy, and dispute handling are blocked.",
    resolution:
      "Ask the client to define the cancellation window, refund method, and who carries any payment fee.",
    reqCodes: ["REQ-009"],
    status: "open",
  },
  {
    kind: "ambiguity",
    title: "Online payment scope is still open",
    description:
      "Online payment is mentioned, but the provider, timing, and whether cash on pickup is also accepted are not defined.",
    severity: "high",
    impact: "Checkout, reconciliation, and security work cannot be estimated reliably.",
    resolution:
      "Confirm the payment method and whether payment is taken when the order is placed or at pickup.",
    reqCodes: ["REQ-004"],
    status: "open",
  },
  {
    kind: "contradiction",
    title: "Delivery was mentioned, then ruled out",
    description:
      "The first idea said customers could choose delivery. The client later confirmed pickup only and said the bakery is not set up for delivery.",
    severity: "medium",
    impact:
      "A draft built from the first idea alone could promise delivery the bakery cannot fulfil.",
    resolution:
      "The client decision is recorded: pickup only. Delivery is excluded from the first release and shown in out-of-scope items.",
    reqCodes: ["REQ-005"],
    status: "resolved",
  },
  {
    kind: "dependency",
    title: "Order confirmation depends on email delivery",
    description:
      "The bakery promises email confirmation within one business day, but no sending domain or email service is selected.",
    severity: "medium",
    impact: "Order confirmations may not arrive reliably or may be marked as spam.",
    resolution:
      "Choose an email provider and sending domain before checkout copy is finalised.",
    reqCodes: ["REQ-007"],
    status: "open",
  },
  {
    kind: "risk",
    title: "The 48-hour lead time must be enforced at checkout",
    description:
      "The client confirmed a 48-hour minimum. If the date picker allows a shorter window, staff will have to reject or reschedule orders manually.",
    severity: "medium",
    impact: "Kitchen capacity is overcommitted and customers receive unrealistic promise dates.",
    resolution:
      "Block collection dates inside the 48-hour window and show the rule clearly before payment.",
    reqCodes: ["REQ-007"],
    status: "open",
  },
  {
    kind: "ambiguity",
    title: "Device and accessibility expectations are undefined",
    description:
      "The idea does not say which devices customers use or what accessibility standard the bakery expects.",
    severity: "medium",
    impact: "Layout, testing, and acceptance criteria may need rework late in delivery.",
    resolution:
      "Ask which devices matter most and agree an accessibility baseline for launch.",
    reqCodes: ["REQ-008"],
    status: "open",
  },
  {
    kind: "missing_information",
    title: "Customer data fields are not defined",
    description:
      "The client skipped the question about which customer details are needed for an order. Assumptions here could collect too much or too little.",
    severity: "medium",
    impact: "Checkout fields and the privacy notice cannot be finalised.",
    resolution:
      "List the minimum details needed to prepare and confirm an order, then update the linked requirement.",
    reqCodes: ["REQ-010"],
    status: "open",
  },
]);

const bakeryActivity = buildActivity("bakery", bakeryId, [
  {
    type: "brief_audited",
    title: "Brief v2 audit completed",
    detail:
      "Audit result: needs review. 5 pending approvals, 1 unapproved assumption, and 2 open high-priority questions.",
    createdAt: "2026-12-16T15:10:00.000Z",
  },
  {
    type: "brief_generated",
    title: "Brief v2 generated",
    detail: "Built from 10 active requirements and 7 clarification questions.",
    createdAt: "2026-12-16T15:10:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-005 · Pickup from the bakery",
    createdAt: "2026-12-16T11:05:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-007 · 48-hour lead time for cake orders",
    createdAt: "2026-12-16T11:02:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-003 · Place a cake order online",
    createdAt: "2026-12-15T16:42:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-002 · Browse the cake range",
    createdAt: "2026-12-15T16:41:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-001 · Public bakery website",
    createdAt: "2026-12-15T16:40:00.000Z",
  },
  {
    type: "question_skipped",
    title: "Question skipped",
    detail: "What customer information do you need to collect for each order?",
    createdAt: "2026-12-15T10:48:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Guest checkout confirmed for REQ-006. Requirement marked for review.",
    createdAt: "2026-12-15T10:31:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "48-hour lead time confirmed for REQ-007. Requirement marked for review.",
    createdAt: "2026-12-15T10:22:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Pickup-only decision recorded for REQ-005. Requirement marked for review.",
    createdAt: "2026-12-15T10:15:00.000Z",
  },
  {
    type: "analysis_completed",
    title: "Analysis completed",
    detail: "10 requirements extracted. 7 clarification questions generated.",
    createdAt: "2026-12-08T09:32:00.000Z",
  },
  {
    type: "project_created",
    title: "Project created",
    detail: "Initial idea captured and ready for analysis.",
    createdAt: "2026-12-08T09:30:00.000Z",
  },
]);

const bakeryCore: Project = {
  id: bakeryId,
  title: "Hearth & Crumb — Online Bakery",
  description:
    "A direct-to-customer website for a neighbourhood bakery, with cake browsing and online ordering.",
  industry: "Hospitality & Food",
  initialIdea:
    "I want a website for my bakery where customers can order cakes online. We bake everything fresh daily and want to make ordering birthday cakes easier for our regulars. I think customers should be able to pay online and either pick up their order or get it delivered.",
  status: "awaiting_client_review",
  createdAt: bakeryCreatedAt,
  updatedAt: bakeryUpdatedAt,
  requirements: bakeryRequirements,
  questions: bakeryQuestions,
  gaps: bakeryGaps,
  briefs: [],
  activity: bakeryActivity,
  analysisContext: {
    targetUsers: [
      "Regular and new customers ordering celebration cakes",
      "Bakery owners and counter staff who confirm and prepare orders",
    ],
    outOfScope: [
      "Home delivery and courier fulfilment (the client confirmed pickup only)",
      "Customer accounts and saved order history (the client chose guest checkout)",
      "Inventory, point-of-sale, or loyalty integrations not requested by the client",
    ],
    technicalConstraints: [
      "Customers must be able to order on a phone without installing an app.",
      "The 48-hour lead time must be enforced before an order is confirmed.",
      "No customer account data should be stored for guest orders.",
    ],
    dependencies: [
      "Payment provider and merchant account (to be selected)",
      "Email delivery for order confirmations (provider and sending domain to be selected)",
    ],
    acceptanceCriteria: [
      "A customer can browse cakes, choose pickup, and submit an order with at least 48 hours notice.",
      "The order confirmation states the pickup date, location, and what happens next.",
      "Same-day and delivery options are not offered at checkout.",
      "Bakery staff receive every order with the cake, pickup date, and customer contact details.",
    ],
    businessObjective:
      "Make it simple for regular and new customers to order celebration cakes online, reduce counter admin, and protect kitchen capacity with a clear 48-hour lead time.",
    problemStatement:
      "Regulars currently order cakes in person or by message. That pulls staff away from the counter and makes pickup dates easy to miscommunicate. The bakery needs one clear online path for cake selection, pickup, and confirmation — without adding delivery or accounts in the first release.",
  },
};

const bakeryBrief = createSeedBrief(bakeryCore, {
  id: "bakery-brief-002",
  version: 2,
  createdAt: bakeryUpdatedAt,
});

const bakeryProject: Project = { ...bakeryCore, briefs: [bakeryBrief] };

/* -------------------------------------------------------------------------- */
/* 2. Fieldnote — Site Inspection App                                         */
/* -------------------------------------------------------------------------- */

const fieldnoteId = "8c5d9e2a-1f6b-4a7c-b3e8-2d9f0a1b6c22";
const fieldnoteCreatedAt = "2026-12-11T08:15:00.000Z";
const fieldnoteUpdatedAt = "2026-12-16T09:35:00.000Z";

const fieldnoteRequirements = buildRequirements(
  "fieldnote",
  fieldnoteId,
  fieldnoteCreatedAt,
  fieldnoteUpdatedAt,
  [
    {
      title: "Capture photo evidence on site",
      description:
        "Supervisors can attach photos to an inspection record from their phone while on site.",
      category: "functional",
      status: "confirmed",
      evidence: "capture photos and checklist results",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Complete digital inspection checklists",
      description:
        "Each site visit uses a structured checklist that the supervisor can complete on a phone.",
      category: "functional",
      status: "confirmed",
      evidence: "capture photos and checklist results",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Attach voice notes to inspections",
      description:
        "Supervisors can record a short voice note on a checklist item. Searchable transcription is not confirmed.",
      category: "functional",
      status: "unclear",
      evidence: "add a voice note",
      sourceType: "initial_input",
      approvalStatus: "pending",
      priority: "medium",
    },
    {
      title: "Send a daily inspection report",
      description:
        "A completed visit can be sent to the project manager as a daily report.",
      category: "functional",
      status: "confirmed",
      evidence: "send a daily report to the project manager.",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Continue inspections without a signal",
      description:
        "Supervisors can keep capturing photos, checklist results, and notes when there is no mobile signal.",
      category: "functional",
      status: "confirmed",
      evidence: "It should work when there is no signal in basements or lift shafts.",
      sourceType: "initial_input",
      approvalStatus: "pending",
      priority: "high",
    },
    {
      title: "Manager dashboard for open issues",
      description:
        "Project managers can open a simple dashboard that shows open issues raised from site visits.",
      category: "functional",
      status: "confirmed",
      evidence: "Managers need a simple dashboard to see open issues.",
      sourceType: "initial_input",
      approvalStatus: "pending",
      priority: "medium",
    },
    {
      title: "Procore integration timing",
      description:
        "The client deferred Procore. Integration may be revisited after the first rollout.",
      category: "integration",
      status: "confirmed",
      evidence: "Defer Procore to a later phase. Revisit after the first rollout.",
      sourceType: "client_answer",
      approvalStatus: "pending",
      priority: "medium",
      updatedAt: "2026-12-16T09:10:00.000Z",
    },
    {
      title: "Role-based access for managers and supervisors",
      description:
        "Assumed: supervisors capture records and project managers see issues for their sites. Roles and permissions were not described.",
      category: "security",
      status: "assumption",
      evidence:
        "AI inference: the idea does not define roles, permissions, or who may see which sites.",
      sourceType: "ai_inference",
      approvalStatus: "pending",
      priority: "high",
    },
    {
      title: "Automatic sync when a connection returns",
      description:
        "Offline inspection records upload automatically when the device regains a signal.",
      category: "non_functional",
      status: "confirmed",
      evidence: "Sync automatically when signal returns.",
      sourceType: "client_answer",
      approvalStatus: "pending",
      priority: "high",
      updatedAt: "2026-12-16T09:25:00.000Z",
    },
  ],
);

const fieldnoteQuestions = buildQuestions(
  "fieldnote",
  fieldnoteId,
  fieldnoteCreatedAt,
  fieldnoteUpdatedAt,
  fieldnoteRequirements,
  [
    {
      reqCode: "REQ-003",
      question: "Should voice notes be transcribed into searchable text, or is the audio recording enough?",
      reason:
        "Transcription adds a speech-to-text dependency and changes how managers review findings.",
      priority: "high",
      answerType: "text",
    },
    {
      reqCode: null,
      question: "Which devices do supervisors use on site?",
      reason:
        "Device support decides testing effort and whether rugged cases, small screens, or older operating systems must be handled.",
      priority: "medium",
      answerType: "multi_choice",
      options: ["Company iPhones", "Company Android phones", "Tablets", "Rugged handheld devices"],
    },
    {
      reqCode: "REQ-007",
      question: "Is the Procore integration required for launch?",
      reason:
        "An integration with an external system is a major dependency and changes the launch timeline.",
      priority: "high",
      answerType: "single_choice",
      options: [
        "Include Procore at launch",
        "Defer Procore to a later phase",
        "Procore is not needed",
      ],
      status: "answered",
      answer: "Defer Procore to a later phase. Revisit after the first rollout.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Deferred by the client. Procore is excluded from launch scope.",
      answeredAt: "2026-12-16T09:10:00.000Z",
    },
    {
      reqCode: "REQ-008",
      question: "Should project managers see every site, or only the sites assigned to them?",
      reason:
        "The answer defines the permission model and how the manager dashboard is structured.",
      priority: "high",
      answerType: "text",
    },
    {
      reqCode: "REQ-009",
      question: "When a supervisor works offline, should the app sync automatically or only when they tap Sync?",
      reason:
        "The sync trigger affects battery use, data costs, and how quickly managers see new issues.",
      priority: "medium",
      answerType: "single_choice",
      options: [
        "Sync automatically when signal returns",
        "Sync only when the supervisor taps Sync",
        "Either is fine",
      ],
      status: "answered",
      answer: "Sync automatically when signal returns.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Automatic sync selected. Conflict handling still needs definition.",
      answeredAt: "2026-12-16T09:25:00.000Z",
    },
    {
      reqCode: "REQ-004",
      question: "When should the daily report be sent to the project manager?",
      reason:
        "A fixed schedule and an on-demand action need different background processing and expectations.",
      priority: "medium",
      answerType: "single_choice",
      options: [
        "Automatically at a fixed time each evening",
        "When the supervisor taps Send",
        "Both options",
      ],
      status: "answered",
      answer: "When the supervisor taps Send.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Reports are sent on demand by the supervisor after a visit is completed.",
      answeredAt: "2026-12-16T09:18:00.000Z",
    },
    {
      reqCode: "REQ-006",
      question: "Which issues should appear first on the manager dashboard?",
      reason:
        "The dashboard should be shaped around what managers need to act on, not just a full list of records.",
      priority: "low",
      answerType: "text",
    },
  ],
);

const fieldnoteGaps = buildGaps("fieldnote", fieldnoteId, fieldnoteRequirements, [
  {
    kind: "ambiguity",
    title: "Voice note transcription is not decided",
    description:
      "The client asked for voice notes but did not say whether they must be transcribed into searchable text.",
    severity: "high",
    impact:
      "Transcription adds a third-party speech service, cost, and review work. Building it without agreement risks unused scope.",
    resolution:
      "Ask whether a playable recording is enough for managers or searchable text is required.",
    reqCodes: ["REQ-003"],
    status: "open",
  },
  {
    kind: "risk",
    title: "Sync failures could lose inspection records",
    description:
      "Offline capture is confirmed, but conflict handling and retry behaviour are not defined. A failed sync could leave a record only on the device.",
    severity: "high",
    impact:
      "Supervisors could lose evidence, or managers could act on incomplete inspection reports.",
    resolution:
      "Agree how conflicts are resolved, show sync state clearly on each record, and keep a local copy until the server confirms upload.",
    reqCodes: ["REQ-009", "REQ-005"],
    status: "open",
  },
  {
    kind: "dependency",
    title: "Procore scope was creating a stale dependency",
    description:
      "Early drafts treated Procore as a possible launch integration. The client has since deferred it.",
    severity: "medium",
    impact: "Keeping Procore in launch scope would add credentials, mapping work, and vendor coordination.",
    resolution:
      "The client deferred Procore. The launch scope excludes it and the decision is recorded in REQ-007.",
    reqCodes: ["REQ-007"],
    status: "resolved",
  },
  {
    kind: "missing_information",
    title: "Offline storage limits are undefined",
    description:
      "The idea does not say how many inspections or photos must be stored on a device before syncing.",
    severity: "high",
    impact: "Photo storage volume and device requirements cannot be sized with confidence.",
    resolution:
      "Confirm the longest expected offline period, photos per inspection, and whether older reports can be removed from the device.",
    reqCodes: ["REQ-009", "REQ-005"],
    status: "open",
  },
  {
    kind: "missing_information",
    title: "Supervisor device fleet is not confirmed",
    description:
      "The client has not confirmed whether supervisors use company iPhones, Android phones, tablets, or a mix.",
    severity: "medium",
    impact: "Testing effort and layout priorities depend on the devices that must be supported.",
    resolution:
      "List the devices and operating-system versions currently used by supervisors.",
    reqCodes: [],
    status: "open",
  },
]);

const fieldnoteActivity = buildActivity("fieldnote", fieldnoteId, [
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Automatic sync confirmed for REQ-009. Requirement marked for review.",
    createdAt: "2026-12-16T09:25:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Reports are sent on demand. REQ-004 marked for review.",
    createdAt: "2026-12-16T09:18:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Procore deferred for REQ-007. Requirement marked for review.",
    createdAt: "2026-12-16T09:10:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-004 · Send a daily inspection report",
    createdAt: "2026-12-15T14:20:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-002 · Complete digital inspection checklists",
    createdAt: "2026-12-15T14:18:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-001 · Capture photo evidence on site",
    createdAt: "2026-12-15T14:15:00.000Z",
  },
  {
    type: "analysis_completed",
    title: "Analysis completed",
    detail: "9 requirements extracted. 7 clarification questions generated.",
    createdAt: "2026-12-11T08:17:00.000Z",
  },
  {
    type: "project_created",
    title: "Project created",
    detail: "Initial idea captured and ready for analysis.",
    createdAt: "2026-12-11T08:15:00.000Z",
  },
]);

const fieldnoteProject: Project = {
  id: fieldnoteId,
  title: "Fieldnote — Site Inspection App",
  description:
    "A mobile-first inspection tool for construction supervisors who document site visits and share issues with project managers.",
  industry: "Construction & Field Services",
  initialIdea:
    "Our supervisors visit three to five construction sites a day and write notes on paper. I want a mobile app where they can capture photos and checklist results, add a voice note, and send a daily report to the project manager. It should work when there is no signal in basements or lift shafts. Managers need a simple dashboard to see open issues. We may connect it to Procore later, but I am not sure whether that is needed for launch.",
  status: "clarification_required",
  createdAt: fieldnoteCreatedAt,
  updatedAt: fieldnoteUpdatedAt,
  requirements: fieldnoteRequirements,
  questions: fieldnoteQuestions,
  gaps: fieldnoteGaps,
  briefs: [],
  activity: fieldnoteActivity,
  analysisContext: {
    targetUsers: [
      "Construction supervisors who record site visits from a phone",
      "Project managers who review open issues and daily reports",
    ],
    outOfScope: [
      "Procore or other system integrations in the first release (deferred by the client)",
      "Full project-management, scheduling, or finance tooling",
      "Company device procurement and mobile-device management",
    ],
    technicalConstraints: [
      "Capture must keep working without a mobile connection.",
      "Records must stay on the device until upload is confirmed.",
      "Photos and voice notes must use storage efficiently on company phones.",
    ],
    dependencies: [
      "Device policy for supervisors (company or personal phones)",
      "Offline storage and sync design",
      "Push or email channel for report delivery",
    ],
    acceptanceCriteria: [
      "A supervisor can complete a checklist with photos and a voice note offline, then see it sync when signal returns.",
      "A project manager can open the dashboard and see each open issue with its site, date, and evidence.",
      "A supervisor can send the daily report on demand and see that it was delivered.",
      "No captured record is lost if the app closes before syncing.",
    ],
    businessObjective:
      "Replace paper site notes with a reliable mobile record that works without signal, so project managers see open issues the same day and supervisors finish reporting before leaving site.",
    problemStatement:
      "Supervisors currently write site notes on paper across three to five visits a day. Notes reach managers late, photos are hard to match to issues, and basements or lift shafts block live updates. The first release needs dependable offline capture and a simple issue view, without taking on a Procore integration yet.",
  },
};

/* -------------------------------------------------------------------------- */
/* 3. Northstar Clinic — Patient Intake Portal                                */
/* -------------------------------------------------------------------------- */

const clinicId = "b1e4f6a8-3c2d-4e5f-9a7b-0c1d2e3f4a33";
const clinicCreatedAt = "2026-11-24T10:00:00.000Z";
const clinicUpdatedAt = "2026-12-12T14:05:00.000Z";

const clinicRequirements = buildRequirements(
  "clinic",
  clinicId,
  clinicCreatedAt,
  clinicUpdatedAt,
  [
    {
      title: "Secure patient intake form",
      description:
        "Patients can complete their pre-visit details online instead of filling in a paper form in the waiting room.",
      category: "functional",
      status: "confirmed",
      evidence:
        "I want a secure patient intake portal where patients can complete their details before the visit",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Upload insurance documents",
      description:
        "Patients can upload a photo or PDF of their insurance card or policy document before the visit.",
      category: "functional",
      status: "confirmed",
      evidence: "upload insurance documents",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Choose a preferred appointment time",
      description:
        "Patients can select a preferred day, time window, and clinician when they complete intake.",
      category: "functional",
      status: "confirmed",
      evidence: "Preferred day, time window, and clinician.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "medium",
    },
    {
      title: "Receptionist review queue",
      description:
        "Receptionists can see which patients have completed their intake and open the submitted details before the visit.",
      category: "functional",
      status: "confirmed",
      evidence: "Receptionists should see completed forms before the patient arrives.",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Accessible, plain-language experience",
      description:
        "The portal meets WCAG 2.2 AA, uses plain-language labels, and has large touch targets for older patients.",
      category: "usability",
      status: "confirmed",
      evidence: "WCAG 2.2 AA, with plain-language labels and large touch targets.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Encryption in transit and at rest",
      description:
        "Patient details and uploaded documents are encrypted in transit and at rest, using the clinic’s approved hosting environment.",
      category: "security",
      status: "confirmed",
      evidence: "I want a secure patient intake portal",
      sourceType: "initial_input",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Data retention follows clinic policy",
      description:
        "Intake data is kept for seven years after the last visit, unless a patient requests deletion under clinic policy.",
      category: "constraint",
      status: "confirmed",
      evidence:
        "Seven years after the last visit, unless a patient requests deletion under clinic policy.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "high",
    },
    {
      title: "Scheduling calendar integration",
      description:
        "Preferred appointment choices sync with the existing scheduling system through its secure API every 15 minutes.",
      category: "integration",
      status: "confirmed",
      evidence:
        "Sync with the existing scheduling system every 15 minutes. The vendor supports a secure API.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "medium",
    },
    {
      title: "Caregiver proxy access",
      description:
        "A parent or caregiver can complete intake for a dependant under 18, or for a patient who gives consent.",
      category: "functional",
      status: "confirmed",
      evidence:
        "Caregiver access is allowed for dependants under 18 and for patients who give consent.",
      sourceType: "client_answer",
      approvalStatus: "approved",
      priority: "medium",
    },
    {
      title: "SMS appointment reminders",
      description:
        "AI suggestion: send appointment reminders by SMS. The client did not request this and rejected it in review.",
      category: "functional",
      status: "assumption",
      evidence:
        "AI inference: SMS reminders are a common clinic feature, but the client did not request them.",
      sourceType: "ai_inference",
      approvalStatus: "rejected",
      priority: "low",
    },
  ],
);

const clinicQuestions = buildQuestions(
  "clinic",
  clinicId,
  clinicCreatedAt,
  clinicUpdatedAt,
  clinicRequirements,
  [
    {
      reqCode: "REQ-007",
      question: "How long must patient intake data be retained, and when may a patient request deletion?",
      reason:
        "Retention rules decide storage design, access controls, and the deletion workflow.",
      priority: "high",
      answerType: "text",
      status: "answered",
      answer:
        "Seven years after the last visit, unless a patient requests deletion under clinic policy.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Retention rule recorded. A compliance officer will supply the full policy before build.",
      answeredAt: "2026-12-03T11:10:00.000Z",
    },
    {
      reqCode: "REQ-005",
      question: "Which accessibility standard should the patient portal meet?",
      reason:
        "A named standard makes accessibility testable and prevents late rework.",
      priority: "high",
      answerType: "single_choice",
      options: ["WCAG 2.1 A", "WCAG 2.2 AA", "No formal standard for launch"],
      status: "answered",
      answer: "WCAG 2.2 AA, with plain-language labels and large touch targets.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "WCAG 2.2 AA plus plain language and large touch targets agreed for launch.",
      answeredAt: "2026-12-03T11:22:00.000Z",
    },
    {
      reqCode: "REQ-008",
      question: "Does the existing scheduling system support an API, and how often should appointments sync?",
      reason:
        "The integration is only possible if the vendor exposes a supported API, and sync frequency sets the architecture.",
      priority: "high",
      answerType: "text",
      status: "answered",
      answer:
        "Sync with the existing scheduling system every 15 minutes. The vendor supports a secure API.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Secure API confirmed by the client. Sync interval set to 15 minutes.",
      answeredAt: "2026-12-04T15:05:00.000Z",
    },
    {
      reqCode: "REQ-003",
      question: "Which appointment preferences should patients be able to choose?",
      reason:
        "The intake form should only ask for preferences the scheduling team can actually honour.",
      priority: "medium",
      answerType: "multi_choice",
      options: ["Preferred day", "Time window", "Clinician", "Clinic location"],
      status: "answered",
      answer: "Preferred day, time window, and clinician.",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes: "Three preferences confirmed: day, time window, and clinician.",
      answeredAt: "2026-12-04T15:16:00.000Z",
    },
    {
      reqCode: "REQ-009",
      question: "Should patients be able to complete intake for a dependant or someone they care for?",
      reason:
        "Proxy access changes identity checks, consent capture, and who can see a patient record.",
      priority: "medium",
      answerType: "boolean",
      options: ["Yes", "No"],
      status: "answered",
      answer: "Yes",
      answerStatus: "answered",
      validationStatus: "accepted",
      validationNotes:
        "Caregiver proxy access is allowed for dependants under 18 and for patients who give consent.",
      answeredAt: "2026-12-05T09:40:00.000Z",
    },
  ],
);

const clinicGaps = buildGaps("clinic", clinicId, clinicRequirements, [
  {
    kind: "missing_information",
    title: "Retention period was not stated",
    description: "The initial idea referred to a clinic policy but did not give the retention period.",
    severity: "high",
    impact: "Storage design and deletion controls could not be defined.",
    resolution:
      "The client confirmed seven years after the last visit, with deletion on request under clinic policy.",
    reqCodes: ["REQ-007"],
    status: "resolved",
  },
  {
    kind: "ambiguity",
    title: "Accessibility expectations needed a standard",
    description:
      "The idea asked for an experience that is easy for older patients but named no measurable standard.",
    severity: "high",
    impact: "Accessibility could not be tested or accepted objectively.",
    resolution: "WCAG 2.2 AA was agreed, with plain-language labels and large touch targets.",
    reqCodes: ["REQ-005"],
    status: "resolved",
  },
  {
    kind: "dependency",
    title: "Scheduling system API required confirmation",
    description:
      "The scheduling integration depended on vendor support that was not confirmed in the idea.",
    severity: "medium",
    impact: "Sync could have required manual workarounds or a longer timeline.",
    resolution:
      "The client confirmed a secure vendor API. Appointments sync every 15 minutes.",
    reqCodes: ["REQ-008"],
    status: "resolved",
  },
  {
    kind: "risk",
    title: "SMS reminders were suggested but not requested",
    description:
      "The mock analysis added SMS reminders as a common clinic feature. The client did not ask for them.",
    severity: "medium",
    impact: "SMS would add provider cost, consent handling, and scope without client agreement.",
    resolution: "Rejected in review. SMS reminders are recorded as out of scope.",
    reqCodes: ["REQ-010"],
    status: "resolved",
  },
]);

const clinicActivity = buildActivity("clinic", clinicId, [
  {
    type: "brief_audited",
    title: "Brief v3 audit completed",
    detail: "Audit result: passed. 9 active requirements approved and no unresolved questions.",
    createdAt: "2026-12-12T14:05:00.000Z",
  },
  {
    type: "brief_generated",
    title: "Brief v3 generated",
    detail: "Final audited brief created from 9 approved requirements.",
    createdAt: "2026-12-12T14:05:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-008 · Scheduling calendar integration",
    createdAt: "2026-12-10T16:25:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-009 · Caregiver proxy access",
    createdAt: "2026-12-10T16:22:00.000Z",
  },
  {
    type: "requirement_rejected",
    title: "Requirement rejected",
    detail: "REQ-010 · SMS appointment reminders — not requested by the client",
    createdAt: "2026-12-10T16:18:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-005 · Accessible, plain-language experience",
    createdAt: "2026-12-10T16:12:00.000Z",
  },
  {
    type: "requirement_approved",
    title: "Requirement approved",
    detail: "REQ-007 · Data retention follows clinic policy",
    createdAt: "2026-12-10T16:08:00.000Z",
  },
  {
    type: "answer_submitted",
    title: "Answer validated",
    detail: "Caregiver proxy access confirmed for REQ-009.",
    createdAt: "2026-12-05T09:40:00.000Z",
  },
  {
    type: "analysis_completed",
    title: "Analysis completed",
    detail: "10 requirements extracted. 5 clarification questions generated.",
    createdAt: "2026-11-24T10:04:00.000Z",
  },
  {
    type: "project_created",
    title: "Project created",
    detail: "Initial idea captured and ready for analysis.",
    createdAt: "2026-11-24T10:00:00.000Z",
  },
]);

const clinicCore: Project = {
  id: clinicId,
  title: "Northstar Clinic — Patient Intake Portal",
  description:
    "A calm, accessible pre-visit intake flow for a multi-specialty clinic, replacing printable PDF forms.",
  industry: "Healthcare & Wellness",
  initialIdea:
    "We are a multi-specialty clinic and our patients fill in paper forms in the waiting room. I want a secure patient intake portal where patients can complete their details before the visit, upload insurance documents, and choose a preferred appointment time. Receptionists should see completed forms before the patient arrives. We must follow our data retention policy, which our compliance officer will share. The portal must be easy to use for older patients, and it should be accessible from a phone or a computer.",
  status: "completed",
  createdAt: clinicCreatedAt,
  updatedAt: clinicUpdatedAt,
  requirements: clinicRequirements,
  questions: clinicQuestions,
  gaps: clinicGaps,
  briefs: [],
  activity: clinicActivity,
  analysisContext: {
    targetUsers: [
      "Patients completing pre-visit intake from home, including older patients",
      "Parents and caregivers completing intake for a dependant or with patient consent",
      "Reception and billing staff who check completed forms and insurance documents",
    ],
    outOfScope: [
      "SMS appointment reminders (rejected in review as not requested by the client)",
      "Clinical notes, diagnosis, or treatment advice",
      "Replacing the existing scheduling or billing systems",
    ],
    technicalConstraints: [
      "Patient data and documents are encrypted in transit and at rest.",
      "Access is limited to the patient, authorised caregivers, and approved reception or billing staff.",
      "Intake data is retained for seven years after the last visit, unless deletion is requested under clinic policy.",
      "The portal must meet WCAG 2.2 AA with plain-language labels and large touch targets.",
    ],
    dependencies: [
      "Clinic compliance officer to supply the full data-retention and deletion policy",
      "Scheduling system vendor secure API and credentials",
      "Clinic-approved encrypted storage environment for insurance documents",
    ],
    acceptanceCriteria: [
      "A patient can complete the intake form, upload insurance documents, and choose a preferred day, time window, and clinician on a phone or computer.",
      "A receptionist can see completed forms before the visit and open the submitted details.",
      "The portal passes a WCAG 2.2 AA review for the core intake journey.",
      "Preferred appointment choices sync with the scheduling system every 15 minutes.",
      "A caregiver can complete intake for a dependant under 18 or for a patient who has given consent.",
    ],
    businessObjective:
      "Replace paper intake forms with a secure, accessible digital flow so patients arrive with paperwork complete, reception has accurate details in advance, and the clinic meets its data-handling obligations.",
    problemStatement:
      "Patients currently complete paper forms in the waiting room, which lengthens check-in, creates transcription work for reception, and makes insurance documents easy to misplace. Older patients need a calm, plain-language experience on phone or computer, while the clinic must keep patient data secure and retain it under its policy.",
  },
};

const clinicBrief = createSeedBrief(clinicCore, {
  id: "clinic-brief-003",
  version: 3,
  createdAt: clinicUpdatedAt,
});

const clinicProject: Project = { ...clinicCore, briefs: [clinicBrief] };

/* -------------------------------------------------------------------------- */

export const seedProjects: Project[] = [
  bakeryProject,
  fieldnoteProject,
  clinicProject,
];
