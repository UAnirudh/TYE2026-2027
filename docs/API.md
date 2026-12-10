# API

**Snapshot: 2026-12-09.** This document lists the route handlers present in `apps/web/app/api/v1` at that time. The
application is under active construction; the file tree is authoritative if this list drifts. The completeness and drawing sections
were added and exercised by tests on 2026-12-09; earlier sections were not re-audited in that pass. There is **no generated
OpenAPI specification** in this repository.

Base path: `/api/v1`. All responses are JSON unless noted, with `cache-control: no-store` and an `x-request-id` header.

---

## 1. Conventions

### Authentication

- Browser sessions use the `cl_session` cookie: opaque token, HTTP-only, SameSite=Lax, `Secure` in production.
- There is no bearer-token or API-key authentication yet. Integrations and machine clients are not supported.
- Route handlers resolve the actor with `apiSession()` or `requireApiPermission(permission)`. The tenant is always the
  session's `municipalityId`; a tenant ID in the body or query is never trusted.
- Platform operators are blocked from tenant permit data in `ensurePermitAccess`; a support-grant flow does not exist.

### Mutations and CSRF

Mutating handlers call `assertSameOrigin()`. If an `Origin` header is present, its host must equal the request `Host`.
Requests without an `Origin` header (non-browser clients) are allowed today, so cookie-authenticated mutations are
protected primarily by SameSite. A CSRF token is not implemented.

### Errors

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Some fields need attention.",
    "details": { "fieldErrors": { "email": ["Invalid email"] } }
  },
  "requestId": "7f2c…"
}
```

| Status | When |
| --- | --- |
| 400 | Malformed JSON, missing context, invalid token |
| 401 | No valid session, invalid credentials |
| 403 | Role lacks permission, cross-origin mutation, platform access without grant |
| 404 | Record absent **or** outside the caller's tenant (existence is not revealed) |
| 409 | Invalid state transition, duplicate account, findings pending |
| 422 | Zod validation failure, unmet transition precondition, invalid workflow |
| 429 | Rate limit exceeded |
| 500 | Unhandled error; internals are not returned |

### Rate limits

Application-level limits are keyed by scope and client IP, stored in `rate_limits` with a fixed window:

| Scope | Limit |
| --- | --- |
| `auth:login` | 10/min |
| `auth:signup` | 5/min |
| `auth:reset` / `auth:reset:consume` | 5/min / 10/min |
| `search` | 120/min |
| `assistant` | 30/min |
| `evaluation:run` | 6/min |
| `analytics:export` | 20/min |
| `completeness` | 12/min |
| `completeness:evaluate` | 20/min |
| `precheck` | 6/min |

`x-forwarded-for` is trusted for the client IP. A production deployment must ensure a trusted proxy sets it.

---

## 2. Endpoints present

These handlers exist in the tree. Presence is not proof of correctness: there is no dedicated request-level API suite,
and this documentation pass did not execute them. Some routes are exercised by the Playwright suite.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/login` | public | Sign in, set session cookie |
| POST | `/auth/logout` | session | Revoke current session |
| POST | `/auth/signup` | public | Create an applicant account |
| GET | `/auth/signup` | public | List municipalities available for self-service signup |
| GET | `/auth/verify-email` | public (token) | Consume an email-verification token |
| POST | `/auth/password-reset` | public | Request a reset link (console email in demo) |
| PUT | `/auth/password-reset` | public (token) | Set a new password and revoke sessions |
| GET | `/notifications` | session | List in-app notifications and unread count |
| POST | `/notifications` | session | Mark one or all notifications read |
| GET | `/search` | session | Global permit/regulation search for the command palette |
| POST | `/assistant/query` | session | Contextual assistant with citations and abstention |
| GET | `/analytics/report.csv` | `analytics.read` | Download a CSV operational summary |
| GET | `/workflows/:id` | `workflow.read` | Workflow definition, current graph, version history |
| PATCH | `/workflows/:id` | `workflow.manage` | Save the canvas as a draft version |
| POST | `/workflows/:id/validate` | `workflow.read` | Validate a graph without saving |
| POST | `/workflows/:id/publish` | `workflow.publish` | Validate and publish a new version |
| POST | `/workflows/:id/test` | `workflow.read` | Deterministic dry run with simulated waits |
| POST | `/evaluations/run` | `evaluation.manage` | Run the rule-engine evaluation for a dataset |

The tree also contains permit, document, review-run, finding-disposition, correction, inspection, assignment, message,
and export handlers. Sections 6 and 7 document the newer completeness and drawing routes; the route list in
[`phase2/IMPLEMENTATION_STATUS.md`](phase2/IMPLEMENTATION_STATUS.md) is the broader inventory. Knowledge-source
authoring, audit-event listing, signed upload URLs, and a developer API are **not implemented**.

---

## 3. Authentication

### `POST /auth/login`

```json
{ "email": "priya.raman@cedarbrook.gov", "password": "Demo!Passw0rd", "redirectTo": "/staff/dashboard" }
```

- `email` is trimmed and lower-cased; `password` is compared with the scrypt hash.
- Invalid credentials return `401 invalid_credentials` with a generic message (no account enumeration).
- Success returns `{ ok, redirectTo, user: { name, role } }` and sets the cookie.
- `redirectTo` is honoured only if it starts with `/`; otherwise the role's home route is used.
- Audit event: `auth.signed_in`.

### `POST /auth/logout`

Revokes the current session (`revoked_at`) and clears the cookie. Returns `{ ok: true }`.

### `POST /auth/signup`

```json
{ "name": "Jordan Reyes", "email": "jordan@example.com", "password": "at-least-10-chars", "municipalitySlug": "cedarbrook" }
```

- Creates a `users` row, an `applicant` membership in the municipality's organisation, an applicant profile, and an
  email-verification token.
- Rejects an existing email with `409 email_in_use`.
- Signs the user in and returns `{ ok, redirectTo: "/portal/dashboard", developmentVerificationUrl? }`.
- `developmentVerificationUrl` is omitted in production; the demo needs it because email is captured to `data/outbox`.
- Rate limited and origin-checked. Self-service **cannot** create staff accounts.

### `GET /auth/verify-email?token=…`

Single-use, 24-hour token. Marks `users.email_verified_at`. Returns `{ ok, message }` or `400`.

### `POST /auth/password-reset`

```json
{ "email": "jordan@example.com" }
```

Always returns 200 with a generic message to avoid enumeration. If the account exists, stores a one-hour token and
queues a console email. In development returns `developmentResetToken`.

### `PUT /auth/password-reset`

```json
{ "token": "…", "password": "new-10-char-password" }
```

Consumes the token, updates the hash, and revokes all sessions for the user. Returns `{ ok, message }`.

---

## 4. Workspace

### `GET /notifications?limit=8`

Returns the signed-in user's latest notifications:

```json
{
  "notifications": [
    { "id": "ntf_…", "title": "Corrections requested", "body": "BLD-2026-0042 — …", "link": "/portal/applications/permit_…", "kind": "action", "read_at": null, "created_at": "2026-12-01T…" }
  ],
  "unread": 3
}
```

`limit` is clamped to 1–50. Never returns another user's notifications.

### `POST /notifications`

```json
{ "id": "ntf_…" }
```

or `{ "all": true }`. Marks read only if the row belongs to the caller. Returns `{ ok: true }`.

### `GET /search?q=…`

Requires at least two characters. Scoped to the caller's tenant; applicants are further scoped to their own permits.

```json
{
  "permits": [{ "id": "permit_…", "number": "BLD-2026-0042", "address": "1420 Cedar Avenue", "status": "CORRECTIONS_REQUIRED" }],
  "regulations": [{ "id": "reg_…", "title": "R-1 dimensional standards", "codeRef": "CMC 18.14" }]
}
```

Regulations are omitted for applicants. `LIKE` wildcards are escaped.

### `POST /assistant/query`

```json
{
  "question": "What side setback applies?",
  "action": "find_applicable_regulations",
  "permitId": "permit_…",
  "findingId": null,
  "route": "/staff/permits/permit_…"
}
```

`action` is one of `summarize_application`, `identify_missing_documents`, `find_applicable_regulations`,
`compare_revisions`, `explain_finding`, `draft_correction`, `summarize_activity`, `find_similar_cases`, `freeform`.
If `permitId` is provided, record access is checked first. The response:

```json
{
  "answer": "…",
  "citations": [{ "codeRef": "CMC 18.14", "sectionNo": "18.14.030(B)", "heading": "Side setback", "excerpt": "…", "sourceUrl": null }],
  "confidence": "grounded",
  "limitations": ["…"],
  "suggestedActions": [{ "label": "Explain the top finding", "kind": "explain_finding" }],
  "securityNotice": null,
  "contextUsed": ["permit", "findings", "regulations"],
  "provider": "local",
  "model": "civiclayer-extractive-v1"
}
```

`confidence` is `grounded`, `partial`, or `insufficient_information`. The assistant does not execute actions. Document
text can trigger a prompt-injection notice; it is never followed.

### `GET /analytics/report.csv?days=7|30|90`

Requires `analytics.read`. Returns `text/csv` with `content-disposition: attachment` and a filename. Includes KPIs, AI
counts, department queues, and stage medians for the caller's municipality.

---

## 5. Workflows and evaluation

### Graph shape

The canvas schema is validated by `apps/web/components/workflow/graph-schema.ts` and executed by
`@civiclayer/workflow-engine`. A graph is `{ nodes: [...], edges: [...] }`; each node has `id`, `type`, `label`,
`position: {x,y}`, and `config`. Edges have `id`, `source`, `target`, optional `label`.

### `GET /workflows/:id`

Returns `{ definition, version, graph, history }`. The definition must belong to the caller's municipality.

### `PATCH /workflows/:id`

```json
{ "graph": { "nodes": [], "edges": [] } }
```

Creates or updates a **draft** version. A published version is never mutated; the next save creates a new draft. Audit:
`workflow.draft_saved`.

### `POST /workflows/:id/validate`

```json
{ "graph": { "nodes": [], "edges": [] } }
```

Returns `{ validation: { valid, issues, warnings, summary } }`. Checks include one start node, reachable nodes, required
configuration, valid edges, and cycles only through pausing nodes (`wait_for_applicant`, `human_approval`).

### `POST /workflows/:id/publish`

Validates and, if valid **and** it contains at least one human-approval node, supersedes the published version and
publishes the new one. Returns `422` with issues otherwise. Audit: `workflow.published`.

### `POST /workflows/:id/test`

```json
{ "graph": { "nodes": [], "edges": [] }, "facts": { "findings.confirmed": 0 } }
```

Runs the deterministic executor with `simulate: true`. Waits are simulated; human-approval nodes still pause because no
actor is present. No permit is modified. The execution log is stored when the definition has a current version. Audit:
`workflow.test_run`.

### `POST /evaluations/run`

```json
{ "datasetId": "eval_…" }
```

Requires `evaluation.manage`. Runs the deterministic rule engine over the dataset's cases and returns
`{ runId, persisted, metrics, results, datasetName }`. Metrics: cases, true/false positives and negatives, precision,
recall, false-positive rate, citation validity, abstention rate, mean latency. This measures rules on synthetic fixtures,
not model accuracy.

---

## 6. Application completeness and applicant pre-check

Deterministic completeness evaluation against the signed-in tenant's permit-type configuration. It never approves,
denies, submits, or changes a permit. See
[`phase9/IMPLEMENTATION_STATUS.md`](phase9/IMPLEMENTATION_STATUS.md) for the engine's constraints.

### `GET /permits/:id/precheck`

Readiness-only read for the applicant's own draft or incomplete application. It applies the same session, tenant,
ownership, and status checks as the POST, and is rate limited to thirty requests a minute. It does not drain jobs, run
the regulatory review, store a report, or write an audit event. The Documents step uses it before the
required-document gate.

```json
{ "readiness": { "schemaVersion": "1.0", "overall": "missing_information", … } }
```

### `POST /permits/:id/precheck`

Applicant-facing advisory check on a draft or incomplete application. Same-origin checked, rate limited to six requests
a minute, and record-authorisation checked. The tenant comes from the session; applicants see only their own permit.
The regulatory portion runs only when at least one current document has finished processing.

Both response paths include `readiness`, a plain-language view derived from the same deterministic completeness report.
The readiness calculation stores no report and writes no audit event. When a document has finished processing, the
route also runs the advisory regulatory review; that review writes its own run records, findings, and
`review.completed` audit event. The check does not change the permit or block submission.

```json
{
  "ready": false,
  "message": "No document has finished processing yet. …",
  "findings": [],
  "readiness": {
    "schemaVersion": "1.0",
    "overall": "missing_information",
    "summary": "Some required information is missing. Add it before you submit.",
    "items": [
      {
        "key": "document:site_plan",
        "label": "site plan",
        "status": "missing_information",
        "detail": "No current document supplies site plan.",
        "action": "Upload this document in the Documents step.",
        "sourceLabel": "SFR required fields and documents",
        "sourceVersion": "fnv1a64:…",
        "kind": "document"
      }
    ],
    "counts": { "missingInformation": 4, "needsClarification": 0, "manualVerification": 0, "unsupported": 0, "configurationProblems": 0 },
    "inputsFingerprint": "fnv1a64:…",
    "deterministic": true,
    "disclaimer": "This check uses the municipality's configured checklist. It is not an approval, …"
  }
}
```

Overall readiness is one of `ready_to_submit`, `missing_information`, `needs_clarification`,
`manual_verification`, or `configuration_problem`. A malformed permit-type configuration returns a
`configuration_problem` item with a contact action; it does not return an error page and does not stop submission. The
`ready` field describes whether the regulatory pre-check ran, not whether the application is approved.

### `GET /permits/:id/completeness`

Returns the most recent stored report for a permit the caller may read, or `latest: null`. Auditors may read it.

```json
{ "permitId": "permit_…", "latest": null }
```

### `POST /permits/:id/completeness`

Same-origin checked, rate limited, and record-authorisation checked. Auditors receive `403 read_only`. If a document is
still queued, the handler drains up to two jobs first. The result is stored under a unique
`(permit_id, fingerprint)`, so an unchanged repeat returns the original row.

```json
{
  "permitId": "permit_…",
  "checkId": "cmp_…",
  "checkedAt": "2026-12-09T…",
  "cached": false,
  "report": {
    "schemaVersion": "1.0",
    "outcome": "incomplete",
    "requirementsTotal": 9,
    "requirementsApplicable": 9,
    "requirementsSatisfied": 7,
    "missingFields": [{ "requirementKey": "stories", "status": "missing" }],
    "missingDocuments": [{ "requirementKey": "document:site_plan", "status": "missing" }],
    "invalidValues": [],
    "undeterminedRequirements": [],
    "potentialInconsistencies": [],
    "consistencyNotEvaluated": [],
    "notInForce": [],
    "unsupportedChecks": [],
    "requiredHumanVerification": ["…"],
    "sourceReferences": [{ "kind": "permit_type_configuration", "label": "SFR required fields and documents", "version": "fnv1a64:…" }],
    "configurationIssues": [],
    "inputsFingerprint": "fnv1a64:…",
    "deterministic": true,
    "disclaimer": "Completeness is not compliance and not a permit decision. …"
  }
}
```

Outcomes are `complete`, `incomplete`, `needs_human_review`, and `configuration_invalid`. `complete` means the configured
fields and documents are present and no configured comparison disagreed. It is not a compliance finding. The GET route
wraps the stored report with `stale` and `staleReason`; it is marked stale when the current answers, documents, or
configuration no longer match its fingerprint, and a clean report is never shown as current after that. The POST route
returns the report itself, and the panel applies the same stale check on render.

### `POST /completeness/evaluate`

Standalone evaluation for a synthetic or external submission. Requires `permit.read.all`. The tenant comes from the
session; the permit type and its requirements come from that tenant's records. No report is stored and no permit is
created or changed; one audit event records the evaluation with counts only.

```json
{
  "permitTypeCode": "SFR",
  "asOf": "2026-12-09",
  "answers": { "relationship": "owner", "stories": 2, "proposed_building_area_sqft": 2000 },
  "documents": [{ "category": "site_plan", "processingStatus": "ready", "version": 1 }],
  "facts": [{ "key": "proposed_building_area_sqft", "value": 2000, "unit": "sqft", "documentId": "external-1", "page": 2 }]
}
```

Returns `{ permitType, report, persisted: false, usageRecorded: true, note }`. The same payload and `asOf` return the same
report and fingerprint. Without `asOf`, the current date is used, so a call on another day can differ. `persisted: false` means no report or permit row was written; the audit event is the only stored
record of the call. Errors: `401` without a session, `403` without `permit.read.all` or without a municipality, `404` for a
permit type not configured in the caller's tenant, `422` for schema validation or invalid stored configuration, `429`
above the rate limit.

**Limitation:** both endpoints authenticate with the browser session cookie. There is no API key, OAuth client, service
account, developer sandbox, or usage meter. A machine integration cannot be issued a credential yet.

---

## 7. Drawing intelligence

### `GET /documents/:id/drawing`

Requires a session and read access to the document's permit. Returns a read-only, deterministic model of the stored
page text for one document version. It does not run OCR, call a model, write a row, or change a permit. `?version=`
selects a stored version; without it, the current version is used. Another tenant's document returns 404. A document
with no stored version returns 404.

Response keys: `schemaVersion`, `documentId`, `versionId`, `verificationStatus`, `pageCount`, `sheets[]`,
`indexEntries[]`, `relationships[]`, `warnings[]`, `stats`, and `disclaimer`. The response echoes the stored document and
version IDs; `verificationStatus` is `unverified` because no person or external method has checked the objects. Each
sheet has `pageNo`, `sheetNumber`, `title`, `titleSource`, `regions[]`, `measurements[]`,
`rejectedMeasurements[]`, `references[]`, and `warnings[]`. A measurement has `raw`, `label`, `display`, `millimetres`,
`system`, `alternates`, `contradiction`, `box`, and `method`. A reference has `raw`, `targetSheetNumber`, `kind`,
`resolved`, and an optional target page. Boxes are normalised page rectangles for evidence navigation.

`millimetres` is the canonical value derived from the explicit text; `raw`, `display`, and `alternates` preserve what was
printed. A dual-unit annotation that disagrees is one measurement with `contradiction: true`, not a silently chosen
value. `titleSource` is `title_block`, `index_inferred`, or `none`. An unresolved reference remains in the response with
`resolved: false`; it is never reconstructed. Scale, slope, pitch, grade, ratio, and per-foot lines are ignored and
counted in `stats.ignoredRatioLines`; they are not parsed as lengths. `stats` and `warnings` count rejected values and
unresolved targets. A page without a native text layer contributes no text or boxes; stored text is not relabelled as
native.

---

## 8. Sealed assessment records

### `GET /permits/:id/assessments`

Requires `finding.read`, a staff role, and record-level access to the permit. Returns the sealed assessment records the
review pipeline created for rule-based findings on this application, each re-verified on read. An applicant receives
`403` even for their own application: these are internal pending assessments, and the applicant portal exposes only
confirmed findings. Another tenant's permit returns 404. The route is read-only: it does not change a finding, a permit,
or a disposition.

```json
{
  "summary": { "total": 4, "verified": 4, "failed": 0, "superseded": 1, "withoutRecord": 1, "activeFindings": 5 },
  "assessments": [
    {
      "id": "asm_…",
      "findingId": "fnd_…",
      "ruleKey": "ZONE-FRONT-SETBACK",
      "ruleName": "Front setback",
      "ruleVersion": 1,
      "outcome": "potential_noncompliance",
      "citation": "CMC 18.14.030 18.14.030(A)",
      "disposition": "pending",
      "superseded": false,
      "integrity": "verified",
      "failures": [],
      "limitations": ["…"],
      "factCount": 3,
      "unresolvedDependencies": 0,
      "createdAt": "2026-12-10T…"
    }
  ],
  "clarification": {
    "groups": [{ "audience": "applicant", "facts": [{ "key": "doc.front_setback_ft", "label": "Front setback" }], "requirements": [{ "key": "ZONE-FRONT-SETBACK", "label": "Front setback" }], "message": "Provide Front setback. This resolves 1 check." }],
    "unresolved": [],
    "selectedFactKeys": ["doc.front_setback_ft"],
    "naiveRequestCount": 2,
    "requestCount": 1,
    "factCount": 1,
    "sharedFactKeys": ["doc.front_setback_ft"],
    "exact": true,
    "notes": ["…"]
  },
  "limitations": ["…"]
}
```

`integrity: "verified"` means the frozen rule, facts, citation snapshot, evidence pointer, tenant, and integrity hash
agree when the record is checked again. It is **not** a compliance result. `failed` records list each failure and must not
be relied on until a reviewer resolves them. `withoutRecord` counts active findings that have no sealed record; a
cross-document contradiction is deliberately one of them because it has no rule to re-execute. The clarification plan is
advisory: staff approve any official request.

**Limitation:** the endpoint authenticates with the browser session cookie. There is no API key or machine credential.
The integrity hash is not a signature.

---

## 9. Not implemented (roadmap, not current API)

Do not assume these exist because the product brief lists them:

```text
POST   /api/v1/permits/:id/submit
POST   /api/v1/knowledge/search
POST   /api/v1/knowledge/sources
GET    /api/v1/audit-events
POST   /api/v1/documents/file        (signed upload/download; individual files use GET /documents/:id/file)
```

Submission is performed by `POST /permits/:id/transition`, not a dedicated `/submit` route. Knowledge-source authoring,
an audit-event list, signed upload URLs, webhooks, API keys, and agent tool execution are not implemented. Findings are
returned by `GET /permits/:id`; there is no separate findings collection route.

---

## 10. Versioning and compatibility

- The path is versioned (`/api/v1`). There is no deprecation policy yet.
- JSON field names are camelCase at the API boundary and snake_case in the database; route handlers map explicitly.
- Dates are ISO-8601 UTC strings. Money is integer cents in the database; CSV/UI formatting is separate.
- Clients should treat unknown fields as additive and handle `404` for records outside their tenant.
- There is no OpenAPI document, SDK, webhook, or machine-to-machine authentication. Those are prerequisites for a real
  integration programme.

---

## 11. Testing the API locally

Use a cookie jar so the session persists:

```bash
curl -s -c /tmp/cl.txt -X POST http://127.0.0.1:3100/api/v1/auth/login \
  -H 'content-type: application/json' -H 'origin: http://127.0.0.1:3100' \
  --data '{"email":"dana.whitfield@cedarbrook.gov","password":"Demo!Passw0rd"}'

curl -s -b /tmp/cl.txt http://127.0.0.1:3100/api/v1/notifications
```

A mutation from a different `Origin` must return `403 csrf_failed`. A request without a cookie must return
`401 unauthenticated`. Cross-tenant reads must return 404, not the record. No automated suite verifies these today.
