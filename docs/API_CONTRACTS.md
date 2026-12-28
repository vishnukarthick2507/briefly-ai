# API Contracts

## Conventions
All endpoints use same-origin Next.js Route Handlers. Validate request and model data with Zod. Backend owns persistence and workflow state. IDs are UUIDs.

Success envelope:
```json
{ "success": true, "data": {}, "error": null }
```
Error envelope:
```json
{ "success": false, "data": null, "error": { "code": "VALIDATION_ERROR", "message": "Please check the submitted input." } }
```
Error codes: VALIDATION_ERROR, NOT_FOUND, CONFLICT, AI_PROVIDER_ERROR, RATE_LIMITED, INTERNAL_ERROR.

## POST /api/projects
Request: `{ "title": "Bakery ordering website", "description": "Customers can view cakes and order online." }`
Data: project object with id, title, description, status, createdAt.

## GET /api/projects/:id
Data: project, requirements array, questions array, latestBrief (nullable).

## POST /api/projects/:id/analyze
Request: `{ "forceRefresh": false }`. Data contains requirements, gaps, risks, dependencies, contradictions, and questions. Each requirement includes id, title, description, category, status, evidence, sourceType, approvalStatus, and priority.

## POST /api/projects/:id/answer
Request: `{ "questionId": "uuid", "answer": "Customers may pick up or request delivery.", "answerStatus": "answered" }`
answerStatus: answered, skipped, undecided. Answer may be null only for skipped/undecided. Data contains saved answer, requirementUpdates, conflicts, and optional followUpQuestion.

## POST /api/projects/:id/generate-brief
Request: `{ "includeUnresolvedItems": true }`. Data contains brief (id, version, auditStatus, content) and audit (missingSections, unsupportedClaims, unapprovedAssumptions, unresolvedHighPriorityQuestions, recommendations).

Suggested brief content keys: executiveSummary, objectives, targetUsers, functionalRequirements, nonFunctionalRequirements, scope, exclusions, constraints, dependencies, risks, acceptanceCriteria, assumptions, openQuestions, traceability.

## GET /api/projects/:id/brief/pdf
Returns application/pdf bytes for the latest saved brief. Return a standard JSON error envelope if no brief exists or PDF generation fails.

## Admin and developer routes
`/api/admin/*` serves the open review portal. Email addresses and phone numbers are masked for visitors, and `PATCH /api/admin/users/:id/role` is refused. `POST /api/developer/session` with `{ "team": "team1" }` opens a team session, and `DELETE` ends it.

## HTTP status guidance
200 read/action; 201 created; 400 invalid request; 404 unknown project/question; 409 conflict requiring user choice; 429 rate limit; 503 temporary provider failure; 500 unexpected error.

## Frontend rules
Frontend calls these APIs only. Do not call Gemini directly or write to Supabase directly for this MVP. Keep enum/property names stable. Display classification and approval separately. Never render an assumption as confirmed.