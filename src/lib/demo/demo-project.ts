import type { Project, Requirement, Question, GapItem, Brief, ActivityEvent, DeveloperClarification } from "@/types";

const now = "2026-12-20T10:00:00.000Z";

const requirements: Requirement[] = [
  { id: "req-1", projectId: "demo", code: "REQ-001", title: "Customers can browse restaurant menus", description: "Customers can view restaurant menus, item details, prices, and availability before placing an order.", category: "functional", status: "confirmed", evidence: "Customers place food orders online.", sourceType: "initial_input", approvalStatus: "approved", priority: "high", createdAt: now, updatedAt: now },
  { id: "req-2", projectId: "demo", code: "REQ-002", title: "Customers can place and pay for orders", description: "Customers can add items to a cart, choose delivery or pickup, and pay by card or digital wallet.", category: "functional", status: "confirmed", evidence: "Customers place food orders online.", sourceType: "initial_input", approvalStatus: "approved", priority: "high", createdAt: now, updatedAt: now },
  { id: "req-3", projectId: "demo", code: "REQ-003", title: "Restaurant staff manage menus", description: "Restaurant staff can create, edit, and deactivate menu items and categories.", category: "functional", status: "confirmed", evidence: "Restaurant staff manage menus.", sourceType: "initial_input", approvalStatus: "approved", priority: "medium", createdAt: now, updatedAt: now },
  { id: "req-4", projectId: "demo", code: "REQ-004", title: "Order status tracking", description: "Customers receive order status updates from placement through delivery.", category: "functional", status: "unclear", evidence: "Not explicitly stated.", sourceType: "ai_inference", approvalStatus: "pending", priority: "medium", createdAt: now, updatedAt: now },
  { id: "req-5", projectId: "demo", code: "REQ-005", title: "Secure payments", description: "All payments are processed through a certified payment provider; no card data is stored.", category: "security", status: "assumption", evidence: "Inferred from online ordering.", sourceType: "ai_inference", approvalStatus: "pending", priority: "high", createdAt: now, updatedAt: now },
  { id: "req-6", projectId: "demo", code: "REQ-006", title: "Performance under load", description: "The system supports at least 500 concurrent users during peak lunch hours.", category: "performance", status: "missing", evidence: "Not stated.", sourceType: "ai_inference", approvalStatus: "not_required", priority: "medium", createdAt: now, updatedAt: now },
  { id: "req-7", projectId: "demo", code: "REQ-007", title: "Admin dashboard", description: "Administrators can view orders, manage restaurants, and handle refunds.", category: "functional", status: "confirmed", evidence: "Restaurant staff manage menus.", sourceType: "initial_input", approvalStatus: "approved", priority: "low", createdAt: now, updatedAt: now },
  { id: "req-8", projectId: "demo", code: "REQ-008", title: "Accessibility compliance", description: "The customer app meets WCAG 2.1 AA accessibility standards.", category: "non_functional", status: "missing", evidence: "Not stated.", sourceType: "ai_inference", approvalStatus: "not_required", priority: "low", createdAt: now, updatedAt: now },
];

const questions: Question[] = [
  { id: "q-1", projectId: "demo", requirementId: "req-4", question: "Should customers receive real-time order status updates or periodic email updates?", reason: "Affects notification infrastructure and cost.", priority: "high", answerType: "single_choice", options: ["Real-time push", "Email updates", "Both"], status: "answered", answer: "Both real-time push and email updates.", answerStatus: "answered", validationStatus: "accepted", validationNotes: "Clear answer accepted.", answeredAt: now, createdAt: now, updatedAt: now },
  { id: "q-2", projectId: "demo", requirementId: "req-5", question: "Which payment provider should be used for card payments?", reason: "Determines PCI scope and fees.", priority: "high", answerType: "text", options: [], status: "answered", answer: "Stripe for card payments.", answerStatus: "answered", validationStatus: "accepted", validationNotes: "Accepted.", answeredAt: now, createdAt: now, updatedAt: now },
  { id: "q-3", projectId: "demo", requirementId: null, question: "What is the target launch city and timeline?", reason: "Affects logistics and marketing.", priority: "medium", answerType: "text", options: [], status: "open", answer: null, answerStatus: null, validationStatus: null, validationNotes: null, answeredAt: null, createdAt: now, updatedAt: now },
  { id: "q-4", projectId: "demo", requirementId: "req-6", question: "What peak traffic volume is expected at launch?", reason: "Determines infrastructure sizing.", priority: "medium", answerType: "text", options: [], status: "skipped", answer: null, answerStatus: "skipped", validationStatus: "undecided", validationNotes: "Skipped by client.", answeredAt: null, createdAt: now, updatedAt: now },
  { id: "q-5", projectId: "demo", requirementId: "req-8", question: "Is WCAG 2.1 AA accessibility compliance required for launch?", reason: "Affects design and testing effort.", priority: "low", answerType: "boolean", options: ["Yes", "No"], status: "undecided", answer: null, answerStatus: "undecided", validationStatus: "undecided", validationNotes: "Client undecided.", answeredAt: null, createdAt: now, updatedAt: now },
];

const gaps: GapItem[] = [
  { id: "gap-1", projectId: "demo", kind: "missing_information", title: "Payment provider not specified", description: "No payment provider was named in the initial idea.", severity: "high", impact: "Blocks payment integration.", resolution: "Client confirmed Stripe.", requirementIds: ["req-5"], status: "resolved" },
  { id: "gap-2", projectId: "demo", kind: "ambiguity", title: "Order status updates unclear", description: "It is unclear whether customers get real-time or email updates.", severity: "medium", impact: "Affects notification design.", resolution: "Client chose both.", requirementIds: ["req-4"], status: "resolved" },
  { id: "gap-3", projectId: "demo", kind: "risk", title: "Peak traffic unknown", description: "No expected peak traffic volume was provided.", severity: "medium", impact: "Risk of under-provisioning.", resolution: "To be confirmed before launch.", requirementIds: ["req-6"], status: "open" },
  { id: "gap-4", projectId: "demo", kind: "missing_information", title: "Accessibility scope undefined", description: "No accessibility standard was stated.", severity: "low", impact: "May affect compliance.", resolution: "Pending client decision.", requirementIds: ["req-8"], status: "open" },
];

const brief: Brief = {
  id: "brief-1",
  projectId: "demo",
  version: 1,
  content: {
    executiveSummary: "A food ordering platform enabling customers to browse menus, place orders, and pay online, with restaurant staff managing menus and administrators overseeing operations.",
    businessObjective: "Increase restaurant revenue through digital ordering and reduce manual order handling.",
    problemStatement: "Restaurants lack a simple, traceable digital ordering channel; customers cannot order online.",
    targetUsers: ["Customers", "Restaurant staff", "Administrators"],
    scope: ["Menu browsing", "Cart and checkout", "Order tracking", "Menu management", "Admin dashboard"],
    outOfScope: ["Delivery driver app", "Loyalty program", "Multi-language support"],
    functionalRequirements: requirements.filter((r) => r.category === "functional").map((r) => ({ id: r.id, code: r.code, title: r.title, description: r.description, status: r.status, approvalStatus: r.approvalStatus, priority: r.priority, evidence: r.evidence, category: r.category, sourceType: r.sourceType })),
    nonFunctionalRequirements: requirements.filter((r) => r.category !== "functional").map((r) => ({ id: r.id, code: r.code, title: r.title, description: r.description, status: r.status, approvalStatus: r.approvalStatus, priority: r.priority, evidence: r.evidence, category: r.category, sourceType: r.sourceType })),
    technicalConstraints: ["Use Stripe for payments", "Must support 500 concurrent users"],
    dependencies: ["Stripe payment API", "Email delivery service", "Push notification service"],
    acceptanceCriteria: ["Customer can place an order end to end", "Staff can update menu items", "Admin can view and refund orders"],
    risks: gaps.filter((g) => g.kind === "risk").map((g) => ({ id: g.id, kind: g.kind, title: g.title, description: g.description, severity: g.severity, mitigation: g.resolution, status: g.status })),
    assumptions: [{ code: "A1", text: "Customers have smartphones with push notification support.", approved: false, evidence: "Inferred." }],
    unresolvedQuestions: questions.filter((q) => q.status !== "answered" && q.status !== "resolved").map((q) => ({ id: q.id, question: q.question, priority: q.priority, status: q.status, reason: q.reason })),
    userRoles: ["Customer", "Restaurant staff", "Administrator"],
    userWorkflows: ["Browse menu", "Place order", "Track order", "Manage menu", "Administer orders"],
    dataRequirements: ["Orders", "Menu items", "Users", "Payments"],
    approvalHistory: ["Requirements reviewed and approved by client."],
    traceability: requirements.map((r) => ({ code: r.code, title: r.title, category: r.category, classification: r.status, approval: r.approvalStatus, sourceType: r.sourceType, evidence: r.evidence })),
  },
  auditStatus: "needs_review",
  audit: { missingSections: [], unsupportedClaims: [], unapprovedAssumptions: 1, pendingApprovals: 2, unresolvedHighPriorityQuestions: 0, unresolvedQuestions: 2, recommendations: ["Resolve open questions before final sign-off.", "Confirm peak traffic capacity."], checkedAt: now },
  createdAt: now,
  createdBy: "demo",
};

const activity: ActivityEvent[] = [
  { id: "act-1", projectId: "demo", type: "project_created", title: "Project created", detail: "Demo project created for evaluation.", createdAt: "2026-12-18T09:00:00.000Z", actorName: "Demo" },
  { id: "act-2", projectId: "demo", type: "analysis_completed", title: "Analysis completed", detail: "4 agents extracted 8 requirements and 5 questions.", createdAt: "2026-12-18T09:10:00.000Z", actorName: "AI" },
  { id: "act-3", projectId: "demo", type: "answer_submitted", title: "Answer submitted", detail: "Client answered payment provider question.", createdAt: "2026-12-19T10:00:00.000Z", actorName: "Accept Customer A" },
  { id: "act-4", projectId: "demo", type: "requirement_approved", title: "Requirement approved", detail: "REQ-001 approved.", createdAt: "2026-12-19T11:00:00.000Z", actorName: "Accept Customer A" },
  { id: "act-5", projectId: "demo", type: "brief_generated", title: "Brief generated", detail: "Project brief v1 generated.", createdAt: "2026-12-20T09:00:00.000Z", actorName: "AI" },
  { id: "act-6", projectId: "demo", type: "clarification_requested", title: "Clarification requested", detail: "Developer requested launch city confirmation.", createdAt: "2026-12-20T09:30:00.000Z", actorName: "Accept Admin" },
];

const clarifications: DeveloperClarification[] = [
  { id: "clar-1", projectId: "demo", requestedBy: "admin", requestedByName: "Accept Admin", subject: "Launch city confirmation", message: "Please confirm the first launch city and payment provider.", status: "responded", createdAt: "2026-12-20T09:30:00.000Z", respondedAt: "2026-12-20T10:00:00.000Z", responses: [{ id: "resp-1", message: "Austin first. Use Stripe for card payments.", respondedBy: "customer", respondedByName: "Accept Customer A", createdAt: "2026-12-20T10:00:00.000Z" }] },
];

export const DEMO_PROJECT: Project = {
  id: "demo",
  title: "Food Ordering Platform – Demo",
  description: "A sample food ordering platform where customers browse menus, place orders, and pay online.",
  industry: "Food & Beverage",
  initialIdea: "I want a website where customers can order food online from local restaurants, and restaurant staff can manage menus.",
  status: "awaiting_client_review",
  createdAt: "2026-12-18T09:00:00.000Z",
  updatedAt: now,
  requirements,
  questions,
  gaps,
  briefs: [brief],
  activity,
  analysisContext: { targetUsers: ["Customers", "Restaurant staff", "Administrators"], outOfScope: ["Delivery driver app"], technicalConstraints: ["Stripe payments"], dependencies: ["Stripe API"], acceptanceCriteria: ["End-to-end order"], businessObjective: "Increase revenue", problemStatement: "No digital ordering", userRoles: ["Customer", "Staff", "Admin"], userWorkflows: ["Order food"], dataRequirements: ["Orders"], integrations: ["Stripe"], exclusions: [], unknowns: [] },
  businessDomain: "Food delivery",
  targetAudience: "Local restaurant customers",
  expectedOutcome: "Digital ordering channel",
  budget: "Not specified",
  timeline: "3 months",
  constraints: "None stated",
  clarifications,
  assignedDeveloperId: null,
  assignedDeveloperName: null,
  ownerName: "Demo Customer",
  ownerEmail: "demo@briefly.ai",
};

export const DEMO_MESSAGES = [
  { id: "m-1", role: "admin" as const, senderName: "Admin team", content: "Welcome to your project! Our team is ready to begin work.", createdAt: "2026-12-18T09:05:00.000Z" },
  { id: "m-2", role: "client" as const, senderName: "Demo Customer", content: "Thanks! Looking forward to the first draft.", createdAt: "2026-12-18T09:10:00.000Z" },
  { id: "m-3", role: "admin" as const, senderName: "Admin team", content: "We have a few clarification questions about the launch city.", createdAt: "2026-12-20T09:30:00.000Z" },
  { id: "m-4", role: "client" as const, senderName: "Demo Customer", content: "Austin first, then expand to other cities.", createdAt: "2026-12-20T10:00:00.000Z" },
];
