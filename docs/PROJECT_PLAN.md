# Briefly AI — Project Plan

## Product
Briefly AI transforms a vague client project idea into a clear, validated, traceable, development-ready project brief.

## User journey
1. Enter a project idea.
2. Extract explicit requirements and source evidence.
3. Classify each item as confirmed, missing, unclear, or assumption.
4. Identify gaps, risks, dependencies, and contradictions.
5. Generate prioritized clarification questions.
6. Capture client answers: answered, skipped, or undecided.
7. Validate answers and flag conflicts.
8. Let the client review and approve requirements.
9. Generate and audit the project brief.
10. Export the brief to PDF.

## Two-day MVP scope
Project creation; requirement extraction with evidence; four-way classification; gap/risk/dependency/contradiction detection; clarification questions; answer validation; separate approval state; structured brief; audit report; PDF export; one complete demo journey.

Out of scope: complex roles, billing, real-time collaboration, external integrations, multiple LLM providers, autonomous agent infrastructure, and advanced analytics.

## Six logical agents
1. Requirement Analyzer
2. Requirement Classifier
3. Gap & Risk Agent
4. Question Generator
5. Answer Validation Agent
6. Brief Generation & Audit Agent

Use one shared Gemini service behind a backend orchestrator. Keep six separate logical modules, prompts, and schemas; batch adjacent stages into fewer model calls where useful. These are not six independent model providers.

## Non-negotiable principles
- Never convert an AI assumption into a client-confirmed requirement without client confirmation.
- Every requirement retains evidence/source.
- Classification status and approval status are separate.
- Preserve original answers and unresolved conflicts.
- Never invent integrations, technology choices, budget, dates, or policies.
- A generated brief is not automatically approved.
- Model output is untrusted until backend validation.

## Example
Input: “I want a website for my bakery where customers can see cakes and order online.” Explicit: bakery website, cake browsing, online ordering. Clarify delivery or pickup, service area, scheduling, payment choice, and cancellation rules. Razorpay, customer accounts, live delivery tracking, and inventory integration are assumptions until confirmed.

## Success criteria
A judge can enter an idea, see traceable requirements, answer a clarification question, observe validation, review the brief and audit, and download a PDF.

## Delivery strategy
Prioritize one complete end-to-end vertical slice over disconnected features. Build and integrate continuously. Label mock data clearly.