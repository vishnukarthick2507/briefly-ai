# Six Agent Specifications

## Shared rules
Each agent has one narrow responsibility, typed JSON output, and a Zod schema. Agents preserve evidence, express uncertainty, and label inferences. They do not write to the database; the orchestrator validates and persists. All six logical modules use one shared Gemini service.

## 1. Requirement Analyzer
Input: original project description and relevant answer history. Output: requirements (title, description, category, evidence quote, source type, confidence), mentioned entities, explicit exclusions, and unknowns. Extract only what is stated; do not invent screens, integrations, roles, workflows, metrics, or technologies.

## 2. Requirement Classifier
Classify items as confirmed, missing, unclear, or assumption, with rationale and evidence reference. An assumption is never confirmed. Approval is a separate dimension.

## 3. Gap & Risk Agent
Output gaps, risks, dependencies, contradictions, impact, mitigation, and related requirement references. Distinguish real contradictions from missing detail. Label inferred risks as analysis, not client statements.

## 4. Question Generator
Output questions, reason, priority (high/medium/low), answer type (text/single_choice/multi_choice/boolean), options, related gap/requirement, and required flag. Ask one decision at a time in plain language. Avoid duplicates. Allow skip/undecided at the product layer. Prioritize scope, cost, security, and architecture decisions.

## 5. Answer Validation Agent
Input: question, original client answer, linked requirements, and relevant previous answers. Output interpretation, validation status (accepted/needs_clarification/conflict/undecided), proposed requirement updates, conflicts, and optional follow-up question. Preserve original answer. Do not silently override approved requirements. Ask follow-up when vague or conflicting.

## 6. Brief Generation & Audit Agent
Brief sections: executive summary, objective, target users, functional and non-functional requirements, scope, exclusions, constraints, dependencies, risks, acceptance criteria, assumptions needing approval, open questions, and traceability. Audit status: pass/needs_review/blocked, plus missing sections, unsupported claims, unapproved assumptions, unresolved high-priority questions, and recommendations. No invented facts or technology decisions. Generation does not equal client approval.

## Shared enums
Requirement category: functional, non_functional, business, constraint, integration, security, performance, usability, other.
Classification: confirmed, missing, unclear, assumption.
Approval: pending, approved, rejected, not_required.

## Orchestration
Analyze/classify → gap/risk and questions → client answers → validate/update proposals → generate brief and audit.

## Example
For a bakery website with online cake ordering, delivery/pickup, service area, order lead time, payment method, and cancellation policy are decisions to clarify. Razorpay, customer accounts, tracking, and inventory sync remain assumptions unless the client confirms them.