import type {
  AnalysisContext,
  AnswerType,
  GapItem,
  Priority,
  Question,
  Requirement,
  RequirementCategory,
} from "@/types";
import { truncate } from "@/lib/utils";

interface Playbook {
  targetUsers: string[];
  outOfScope: string[];
  technicalConstraints: string[];
  dependencies: string[];
  acceptanceCriteria: string[];
}

const PLAYBOOKS: Record<string, Playbook> = {
  "Retail & E-commerce": {
    targetUsers: [
      "Customers who want to browse and buy without visiting a physical store or speaking to staff",
      "Business owners and staff who prepare, confirm, and fulfil orders",
    ],
    outOfScope: [
      "Native mobile apps unless they are approved as separate requirements",
      "Warehouse, ERP, or loyalty integrations that are not in the confirmed scope",
      "Subscription or wholesale programmes not requested by the client",
    ],
    technicalConstraints: [
      "Product, price, and availability content must be simple for non-technical staff to update.",
      "Checkout must work on current mobile browsers.",
    ],
    dependencies: ["Hosting and domain for the storefront", "Email delivery for order confirmations"],
    acceptanceCriteria: [
      "A customer can complete a test order from discovery to confirmation without help from staff.",
      "The order confirmation clearly states the next step, any lead time, and the pickup or delivery arrangement.",
      "Staff can identify and act on every new order without manual re-entry.",
    ],
  },
  "SaaS & Technology": {
    targetUsers: [
      "Primary users who complete the core workflow every day",
      "Administrators or team leads who configure access and review activity",
    ],
    outOfScope: [
      "Enterprise features such as SSO, custom contracts, or dedicated hosting until approved",
      "Native mobile apps unless they appear in confirmed scope",
      "Integrations with tools that are not named in approved requirements",
    ],
    technicalConstraints: [
      "The first release should use a maintainable, well-supported stack with clear ownership.",
      "Product usage data must be handled according to the agreed privacy policy.",
    ],
    dependencies: ["Authentication provider or identity setup", "Hosting and monitoring for the production environment"],
    acceptanceCriteria: [
      "A new user can complete the primary workflow without training or staff assistance.",
      "Access is limited to the roles agreed in the requirements.",
      "Critical actions can be traced for support and debugging.",
    ],
  },
  "Healthcare & Wellness": {
    targetUsers: [
      "Patients or service users completing tasks before an appointment or visit",
      "Reception, clinical, or administrative staff who act on submitted information",
    ],
    outOfScope: [
      "Clinical diagnosis, treatment advice, or decision support unless separately approved",
      "Integration with health records systems not listed in confirmed requirements",
      "Features that store data beyond the agreed retention policy",
    ],
    technicalConstraints: [
      "Only necessary personal and health information may be collected.",
      "Access must follow least-privilege rules and keep an auditable record of changes.",
    ],
    dependencies: ["Compliance review of data handling and retention", "Secure storage for submitted documents"],
    acceptanceCriteria: [
      "A user can complete the flow in plain language, on the devices agreed in scope.",
      "Staff can see who submitted each item and when.",
      "No personal data is visible to people outside the approved roles.",
    ],
  },
  "Education & Training": {
    targetUsers: [
      "Learners who access lessons, materials, or progress records",
      "Teachers, trainers, or administrators who prepare and monitor content",
    ],
    outOfScope: [
      "Accreditation, certification, or formal examination processes unless confirmed",
      "Integration with a student information system that is not listed in scope",
      "Content authoring by the development team beyond agreed launch material",
    ],
    technicalConstraints: [
      "The experience must work on the devices learners commonly use, including low-bandwidth connections.",
      "Learner data must be limited to what is needed for the agreed workflow.",
    ],
    dependencies: ["Finalised learning content and structure", "Hosting for media and learning materials"],
    acceptanceCriteria: [
      "A learner can complete the core activity from start to finish on a supported device.",
      "Trainers or administrators can publish and update content without developer help.",
      "Progress or completion can be checked against the agreed rules.",
    ],
  },
  "Professional Services": {
    targetUsers: [
      "Clients or prospects who want to understand, enquire, or engage with the service",
      "Consultants and support staff who qualify, deliver, or follow up on enquiries",
    ],
    outOfScope: [
      "Full practice-management or billing replacement unless confirmed",
      "Content writing beyond the pages or materials listed in scope",
      "Integrations with CRM or accounting tools not named in approved requirements",
    ],
    technicalConstraints: [
      "Public content must be straightforward for the team to edit.",
      "Enquiry handling must not depend on a single personal inbox.",
    ],
    dependencies: ["Approved brand assets and service descriptions", "Email or CRM destination for enquiries"],
    acceptanceCriteria: [
      "A prospect can find the relevant service and submit a complete enquiry.",
      "The team receives every enquiry with the information needed to respond.",
      "Approved service pages are accurate, accessible, and live on the agreed domain.",
    ],
  },
  "Hospitality & Food": {
    targetUsers: [
      "Guests or customers browsing, booking, or ordering",
      "Front-of-house and kitchen staff who confirm and fulfil requests",
    ],
    outOfScope: [
      "POS, kitchen display, or delivery-marketplace integrations unless confirmed",
      "Loyalty or franchise features not requested by the client",
      "Native apps unless approved in scope",
    ],
    technicalConstraints: [
      "Menus, prices, and availability must be easy for staff to update.",
      "The customer flow must work well on a phone.",
    ],
    dependencies: ["Final menu, pricing, and availability data", "Notification channel for confirmations"],
    acceptanceCriteria: [
      "A guest can complete a test booking or order without staff assistance.",
      "Staff receive the details they need to prepare and confirm the request.",
      "Lead times, cut-off rules, and cancellation terms are visible before confirmation.",
    ],
  },
  "Construction & Field Services": {
    targetUsers: [
      "Field staff who capture records on site, often without reliable signal",
      "Managers and coordinators who review issues and act on reports",
    ],
    outOfScope: [
      "Full project-management or accounting replacement unless confirmed",
      "Integration with site systems that are not named in approved requirements",
      "Hardware procurement and device management",
    ],
    technicalConstraints: [
      "The field workflow must keep working with intermittent or no connectivity.",
      "Captured records must be stored safely and sync without duplicate entries.",
    ],
    dependencies: ["Device policy for field staff", "Offline storage and sync approach"],
    acceptanceCriteria: [
      "A field user can complete a record offline and see it sync when a connection returns.",
      "A manager can see the submitted issue or report with its photos and notes.",
      "No captured record is lost if the app closes before syncing.",
    ],
  },
  "Non-profit & Community": {
    targetUsers: [
      "Community members, volunteers, or beneficiaries who use the service",
      "Staff and volunteers who coordinate requests or publish information",
    ],
    outOfScope: [
      "Donor CRM or finance system replacement unless confirmed",
      "Translation into additional languages beyond the agreed launch set",
      "Features that require ongoing content the team cannot maintain",
    ],
    technicalConstraints: [
      "The experience should be accessible on older phones and slow connections.",
      "The solution must stay affordable and simple for volunteers to maintain.",
    ],
    dependencies: ["Approved safeguarding and privacy policy", "Content owners for launch pages and services"],
    acceptanceCriteria: [
      "A community member can find the service and complete the core action without help.",
      "Staff can respond to every request through the agreed process.",
      "The launch can be maintained by the team without developer support for routine updates.",
    ],
  },
  Other: {
    targetUsers: [
      "End users described in the initial project idea",
      "The client team responsible for reviewing and accepting the delivery",
    ],
    outOfScope: [
      "Features not listed in approved requirements",
      "Unvalidated suggestions and later-phase ideas",
      "Work outside the agreed launch timeline",
    ],
    technicalConstraints: [
      "Requirements should be delivered in a maintained, well-supported stack.",
      "Personal data must be limited to what the agreed workflow needs.",
    ],
    dependencies: ["Client decision-makers for reviews and approvals", "Hosting and domain for launch"],
    acceptanceCriteria: [
      "Every requirement in scope works as described and is accepted by the client.",
      "Every included requirement can be traced to its source evidence and approval state.",
      "A client reviewer can complete the core journey without help from the delivery team.",
    ],
  },
};

interface QuestionSeed {
  question: string;
  reason: string;
  priority: Priority;
  answerType: AnswerType;
  options?: string[];
}

interface IdeaTemplate {
  key: string;
  pattern: RegExp;
  title: string;
  description: string;
  category: RequirementCategory;
  priority: Priority;
  question?: QuestionSeed;
  serviceLabel?: string;
  nonFunctional?: boolean;
}

const IDEA_TEMPLATES: IdeaTemplate[] = [
  {
    key: "order",
    pattern: /\b(order|orders|ordering|checkout|purchase|buy|cart|sell|shop)\b/i,
    title: "Online ordering and checkout",
    description:
      "Users can select an offer and complete an order online, with a clear confirmation of what happens next.",
    category: "functional",
    priority: "high",
    question: {
      question: "What can a user order, and what information is required at checkout?",
      reason: "The order steps, required fields, and confirmation rules drive most of the build.",
      priority: "high",
      answerType: "text",
    },
  },
  {
    key: "payment",
    pattern: /\b(pay|payment|payments|stripe|razorpay|upi|card|checkout)\b/i,
    title: "Online payment handling",
    description:
      "The idea mentions payment online. The provider, timing, and fallback method still need a decision.",
    category: "functional",
    priority: "high",
    question: {
      question: "How should customers pay, and when should payment be taken?",
      reason: "Payment timing affects the checkout flow, refund handling, and who carries the transaction cost.",
      priority: "high",
      answerType: "single_choice",
      options: [
        "Pay online at checkout",
        "Pay later (invoice or on collection)",
        "Both online and in person",
      ],
    },
    serviceLabel: "Payment provider and merchant account",
  },
  {
    key: "booking",
    pattern: /\b(book|booking|appointment|appointments|schedule|scheduling|reservation|reserve)\b/i,
    title: "Online booking and scheduling",
    description:
      "Users can request or reserve a time slot online, and the team can see what has been booked.",
    category: "functional",
    priority: "high",
    question: {
      question: "What cancellation, rescheduling, and no-show rules should apply?",
      reason: "These rules shape the booking flow, confirmation messages, and staff workload.",
      priority: "high",
      answerType: "text",
    },
  },
  {
    key: "accounts",
    pattern: /\b(account|accounts|login|log in|sign in|sign up|register|profile|member|members)\b/i,
    title: "User accounts and access",
    description:
      "Users can create an account and sign in to access the actions described in the idea.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Which actions require an account, and what should guests be able to do?",
      reason: "Account boundaries affect onboarding, privacy, and how much build effort goes into authentication.",
      priority: "medium",
      answerType: "single_choice",
      options: [
        "Account required for everything",
        "Guest access for browsing and checkout",
        "Account optional",
      ],
    },
  },
  {
    key: "dashboard",
    pattern: /\b(dashboard|admin|report|reports|reporting|analytics|insight|insights|track|tracking|manage|management)\b/i,
    title: "Staff dashboard and reporting",
    description:
      "Staff can review activity and manage the information they need to act on requests.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Which decisions should the dashboard support, and which measures matter most?",
      reason: "A dashboard should be shaped around decisions, not just a list of available data.",
      priority: "medium",
      answerType: "text",
    },
  },
  {
    key: "upload",
    pattern: /\b(upload|uploads|document|documents|file|files|photo|photos|image|images|pdf)\b/i,
    title: "File and document uploads",
    description:
      "Users can attach files or photos as part of the workflow, and authorised staff can view them.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Which file types and size limits should be accepted, and where should files be stored?",
      reason: "File handling affects storage cost, security, and the review workflow.",
      priority: "medium",
      answerType: "text",
    },
    serviceLabel: "Secure file storage",
  },
  {
    key: "notification",
    pattern: /\b(notif|notify|notification|notifications|email|emails|sms|reminder|reminders|alert|alerts)\b/i,
    title: "Automated notifications",
    description:
      "The right people receive a clear message when an important action or status change happens.",
    category: "integration",
    priority: "medium",
    question: {
      question: "Which events should trigger a notification, and through which channel?",
      reason: "Notification channels affect cost, consent, and what customers expect after submitting.",
      priority: "medium",
      answerType: "single_choice",
      options: ["Email", "SMS", "Email and SMS", "In-app only"],
    },
    serviceLabel: "Email or SMS delivery provider",
  },
  {
    key: "mobile",
    pattern: /\b(mobile|ios|android|app|apps|smartphone|tablet)\b/i,
    title: "Mobile experience",
    description:
      "The main workflow must work well on the phones or tablets used by the people on the move.",
    category: "usability",
    priority: "medium",
    nonFunctional: true,
    question: {
      question: "Which devices and operating systems must work at launch?",
      reason: "Device support determines testing effort, layout priorities, and whether a native build is needed.",
      priority: "medium",
      answerType: "multi_choice",
      options: ["iPhone", "Android phones", "Tablets", "Desktop browsers"],
    },
  },
  {
    key: "integration",
    pattern: /\b(integrat|integration|integrations|connect|sync|api|procore|xero|quickbooks|salesforce|hubspot|calendar)\b/i,
    title: "Integration with an existing system",
    description:
      "The idea mentions connecting another tool. The system, data flow, and launch timing are not yet defined.",
    category: "integration",
    priority: "high",
    question: {
      question: "Which external system must be integrated, and is it required for launch?",
      reason: "Integrations carry external dependencies and can change the delivery timeline.",
      priority: "high",
      answerType: "text",
    },
    serviceLabel: "External system access and API credentials",
  },
  {
    key: "search",
    pattern: /\b(search|browse|catalog|catalogue|listing|listings|filter|filters)\b/i,
    title: "Search, browse, and filter",
    description:
      "Users can find the right item quickly through search, browsing, or filtering.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Which fields should users be able to search or filter on?",
      reason: "The data model and page layout depend on what people need to narrow down.",
      priority: "low",
      answerType: "text",
    },
  },
  {
    key: "security",
    pattern: /\b(secure|security|privacy|private|confidential|compliance|gdpr|hipaa|encrypt|encrypted|permission|permissions)\b/i,
    title: "Security and data-protection expectations",
    description:
      "The idea asks for a secure service. The data types, access rules, and compliance standard must be confirmed.",
    category: "security",
    priority: "high",
    question: {
      question: "What data will be stored, who may access it, and what retention rules apply?",
      reason: "These answers set the security controls, hosting choices, and review process.",
      priority: "high",
      answerType: "text",
    },
  },
  {
    key: "messaging",
    pattern: /\b(chat|message|messaging|comment|comments|communicat|inbox)\b/i,
    title: "Messaging and updates",
    description:
      "Users and staff can exchange updates within the workflow so decisions do not get lost in email.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Who needs to send and receive messages, and should conversations be private?",
      reason: "Visibility rules and retention for messages affect both design and data handling.",
      priority: "medium",
      answerType: "text",
    },
  },
  {
    key: "ai",
    pattern: /\b(ai|artificial intelligence|machine learning|automat|automation|recommend|recommendations|generate|generation)\b/i,
    title: "AI-assisted or automated behaviour",
    description:
      "The idea includes automation. The decisions that stay with a person, and the review step, must be clear.",
    category: "functional",
    priority: "medium",
    question: {
      question: "Which decisions should be automated, and what must a person review before anything is sent or published?",
      reason: "Human review points set the boundary between assistance and unwanted automatic action.",
      priority: "high",
      answerType: "text",
    },
  },
  {
    key: "offline",
    pattern: /\b(offline|no signal|without internet|no internet|no connection)\b/i,
    title: "Offline access and sync",
    description:
      "The workflow must continue without a connection and reconcile changes when the connection returns.",
    category: "non_functional",
    priority: "high",
    nonFunctional: true,
    question: {
      question: "Which tasks must work without a connection, and how should changes sync when it returns?",
      reason: "Offline support changes the architecture, data model, and testing plan.",
      priority: "high",
      answerType: "text",
    },
  },
];

const MAX_MATCHED_TEMPLATES = 4;

export interface IdeaAnalysis {
  requirements: Requirement[];
  questions: Question[];
  gaps: GapItem[];
  analysisContext: AnalysisContext;
}

/**
 * Deterministic mock analysis used in the frontend demo. It does not call any
 * AI provider. A real backend can replace this behind the project service.
 */
export function analyzeIdea(
  input: {
    title: string;
    description: string;
    industry: string;
    initialIdea: string;
  },
  projectId: string,
  now: string,
  makeId: (prefix?: string) => string,
): IdeaAnalysis {
  const idea = input.initialIdea.trim();
  const sentences =
    idea.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((sentence) => sentence.trim()) ?? [idea];
  const firstSentence = sentences[0] || idea;
  const playbook = PLAYBOOKS[input.industry] ?? PLAYBOOKS.Other;

  const requirements: Requirement[] = [];
  const questionSeeds: Array<{ requirementId: string | null } & QuestionSeed> = [];
  const serviceLabels: string[] = [];
  const serviceRequirementIds: string[] = [];

  const addRequirement = (
    data: Omit<
      Requirement,
      | "id"
      | "projectId"
      | "code"
      | "approvalStatus"
      | "createdAt"
      | "updatedAt"
    >,
    question?: QuestionSeed,
  ): Requirement => {
    const requirement: Requirement = {
      ...data,
      id: makeId("req"),
      projectId,
      code: `REQ-${String(requirements.length + 1).padStart(3, "0")}`,
      approvalStatus: "pending",
      createdAt: now,
      updatedAt: now,
    };
    requirements.push(requirement);
    if (question) {
      questionSeeds.push({ ...question, requirementId: requirement.id });
    }
    return requirement;
  };

  const core = addRequirement(
    {
      title: "Core experience described in the initial idea",
      description: `The solution must deliver the outcome the client described: “${truncate(firstSentence, 260)}”`,
      category: "functional",
      status: "confirmed",
      evidence: firstSentence,
      sourceType: "initial_input",
      priority: "high",
    },
    {
      question: "Walk through the main user journey from start to finish. What must happen at each step?",
      reason: "The idea describes the outcome, but not the full path a user follows to reach it.",
      priority: "high",
      answerType: "text",
    },
  );

  const matchedTemplates = IDEA_TEMPLATES.filter((template) =>
    template.pattern.test(idea),
  ).slice(0, MAX_MATCHED_TEMPLATES);

  for (const template of matchedTemplates) {
    const evidenceSentence =
      sentences.find((sentence) => template.pattern.test(sentence)) ?? firstSentence;
    const requirement = addRequirement(
      {
        title: template.title,
        description: template.description,
        category: template.category,
        status: "confirmed",
        evidence: truncate(evidenceSentence, 300),
        sourceType: "initial_input",
        priority: template.priority,
      },
      template.question,
    );
    if (template.serviceLabel) {
      serviceLabels.push(template.serviceLabel);
      serviceRequirementIds.push(requirement.id);
    }
  }

  const hasAccountTemplate = matchedTemplates.some(
    (template) => template.key === "accounts",
  );

  let accountsRequirement: Requirement | null = null;
  if (!hasAccountTemplate) {
    accountsRequirement = addRequirement(
      {
        title: "User accounts and saved profiles",
        description:
          "AI suggestion: users could create accounts and save their details. The idea does not ask for this.",
        category: "functional",
        status: "assumption",
        evidence:
          "AI inference: the idea does not mention accounts, but saved profiles are a common scope item.",
        sourceType: "ai_inference",
        priority: "medium",
      },
      {
        question: "Should users be able to create accounts, or should guest access be enough?",
        reason: "Accounts add scope for sign-in, privacy, and support. The idea does not request them.",
        priority: "medium",
        answerType: "boolean",
        options: ["Yes, accounts are needed", "No, guest access is enough"],
      },
    );
  }

  const accessibilityRequirement = addRequirement(
    {
      title: "Accessibility and device expectations",
      description:
        "The idea does not state which devices, browsers, or accessibility standard must be supported.",
      category: "usability",
      status: "unclear",
      evidence: "No accessibility standard or device baseline was stated in the initial idea.",
      sourceType: "analyst",
      priority: "medium",
    },
    {
      question: "Which devices and accessibility standard must the solution support at launch?",
      reason: "Device and accessibility expectations affect layout, testing, and acceptance.",
      priority: "medium",
      answerType: "single_choice",
      options: [
        "Mobile-first with WCAG 2.2 AA",
        "Desktop-first with WCAG 2.2 AA",
        "Both desktop and mobile with WCAG 2.2 AA",
        "No formal standard agreed yet",
      ],
    },
  );

  const metricsRequirement = addRequirement(
    {
      title: "Success measures for the first release",
      description:
        "The idea does not say how success will be judged after launch or what reporting is needed.",
      category: "business",
      status: "unclear",
      evidence: "No success metrics were stated in the initial idea.",
      sourceType: "analyst",
      priority: "medium",
    },
    {
      question: "How will you measure success in the first three months after launch?",
      reason: "Without success measures, the team cannot tell whether the first release achieved its goal.",
      priority: "medium",
      answerType: "text",
    },
  );

  const timelineRequirement = addRequirement(
    {
      title: "Timeline and budget guardrails",
      description:
        "No launch date, budget range, or delivery constraint was included in the idea.",
      category: "constraint",
      status: "missing",
      evidence: "No launch date or budget range was included in the initial idea.",
      sourceType: "analyst",
      priority: "high",
    },
    {
      question: "What is the target launch date and the budget range for the first release?",
      reason: "Timeline and budget decide what can realistically be included in the first release.",
      priority: "high",
      answerType: "text",
    },
  );

  const securityRequirement = addRequirement(
    {
      title: "Role-based access and audit history",
      description:
        "AI suggestion: different people will need different levels of access, and important actions should be recorded.",
      category: "security",
      status: "assumption",
      evidence:
        "AI inference: user roles and audit history were not described in the idea.",
      sourceType: "ai_inference",
      priority: "high",
    },
    {
      question: "Who needs access to which data and actions, and what should be recorded in an audit history?",
      reason: "Access rules and audit needs affect data protection, admin screens, and acceptance testing.",
      priority: "high",
      answerType: "text",
    },
  );

  const questions: Question[] = questionSeeds.map((seed) => ({
    id: makeId("q"),
    projectId,
    requirementId: seed.requirementId,
    question: seed.question,
    reason: seed.reason,
    priority: seed.priority,
    answerType: seed.answerType,
    options: seed.options ?? [],
    status: "open",
    answer: null,
    answerStatus: null,
    validationStatus: null,
    validationNotes: null,
    answeredAt: null,
    createdAt: now,
    updatedAt: now,
  }));

  const makeGap = (
    data: Omit<GapItem, "id" | "projectId">,
  ): GapItem => ({
    ...data,
    id: makeId("gap"),
    projectId,
  });

  const gaps: GapItem[] = [
    makeGap({
      kind: "missing_information",
      title: "Timeline and budget guardrails are not defined",
      description:
        "The idea does not include a launch target, budget range, or hard deadline. Without these, scope cannot be prioritised with confidence.",
      severity: "high",
      impact:
        "Estimates, phasing decisions, and trade-offs have no agreed boundary.",
      resolution:
        "Agree a target launch date, a budget range for the first release, and which constraint is fixed.",
      requirementIds: [timelineRequirement.id],
      status: "open",
    }),
    makeGap({
      kind: "ambiguity",
      title: "Success measures are undefined",
      description:
        "The idea describes the desired outcome but not how success will be measured after launch.",
      severity: "medium",
      impact: "The team may deliver the features but miss the outcome the client cares about.",
      resolution:
        "Ask the client to name two or three measures that matter in the first three months.",
      requirementIds: [metricsRequirement.id],
      status: "open",
    }),
    makeGap({
      kind: "ambiguity",
      title: "Accessibility and device expectations are open",
      description:
        "No accessibility standard, browser baseline, or device priority was stated.",
      severity: "medium",
      impact: "Layout, testing, and acceptance criteria may be reworked late.",
      resolution:
        "Confirm the primary devices and the accessibility standard for launch.",
      requirementIds: [accessibilityRequirement.id],
      status: "open",
    }),
    makeGap({
      kind: "risk",
      title: "Access rules are assumed, not agreed",
      description:
        "Role-based access and audit history were suggested by the mock analysis. The client has not confirmed them.",
      severity: "high",
      impact:
        "Building admin permissions or audit logs without agreement can add cost and delay.",
      resolution:
        "Confirm who needs access to which data and actions before including this in scope.",
      requirementIds: [securityRequirement.id],
      status: "open",
    }),
  ];

  if (accountsRequirement) {
    const assumption = accountsRequirement;
    gaps.push(
      makeGap({
        kind: "risk",
        title: "User accounts are an unconfirmed assumption",
        description:
          "The mock analysis added user accounts as a common scope item. The idea does not ask for them.",
        severity: "medium",
        impact: "Sign-in, privacy, and support work would expand scope without client agreement.",
        resolution:
          "Ask whether accounts are required or guest access is enough. Keep the item labelled as an assumption until answered.",
        requirementIds: [assumption.id],
        status: "open",
      }),
    );
  }

  if (serviceLabels.length > 0) {
    gaps.push(
      makeGap({
        kind: "dependency",
        title: "External services need confirmation",
        description: `The idea points to third-party services for: ${serviceLabels.join("; ")}. No provider, account owner, or launch requirement is confirmed.`,
        severity: "medium",
        impact: "Account setup, cost, and integration work can hold up delivery.",
        resolution:
          "Name the provider or account owner for each service and confirm whether it is required for launch.",
        requirementIds: serviceRequirementIds,
        status: "open",
      }),
    );
  }

  const dependencies = [...new Set([...serviceLabels, ...playbook.dependencies])];
  const businessObjective = `Launch a focused first release that delivers the client’s stated outcome for ${input.industry.toLowerCase()} users, without expanding scope before it is validated.`;
  const problemStatement = `The client described the need as: “${truncate(idea, 320)}” The desired outcome is clear, but operating details, access rules, and scope boundaries still need confirmation.`;

  void core;

  return {
    requirements,
    questions,
    gaps,
    analysisContext: {
      targetUsers: playbook.targetUsers,
      outOfScope: playbook.outOfScope,
      technicalConstraints: playbook.technicalConstraints,
      dependencies,
      acceptanceCriteria: playbook.acceptanceCriteria,
      businessObjective,
      problemStatement,
    },
  };
}
