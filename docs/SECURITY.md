# Security

**This is a pre-production prototype. It has not been penetration-tested or independently reviewed, and no security
certification is claimed.** This document describes controls that exist in the code, the threat model they address, and
the gaps that must be closed before a municipal pilot. It is not a substitute for a professional security assessment.

---

## 1. Assets and sensitivity

| Asset | Why it matters | Current location |
| --- | --- | --- |
| Permit applications and applicant contact data | Personal information; public-record obligations | SQLite |
| Architectural drawings and reports | May contain proprietary designs, personal information, security-sensitive building details | Local private storage (`data/storage`) |
| Staff identities and roles | Authority to make decisions | SQLite |
| Session tokens | Account takeover | HTTP-only cookie; hash in SQLite |
| Integration credentials | Access to city systems | Encrypted column (AES-256-GCM) |
| Audit history | Accountability and legal defensibility | SQLite hash chain |
| AI prompts and outputs | May contain document text | Review runs/findings; provider logs (external if enabled) |

---

## 2. Trust boundaries and threat model

### Actors

- Anonymous internet user (should see only marketing and sign-in).
- Authenticated applicant (own records only).
- Authenticated staff (tenant records according to role).
- Municipality administrator (tenant configuration and decisions).
- Platform operator (operations; must not have standing access to tenant documents).
- Malicious or careless insider with database or filesystem access.
- External model provider (only if explicitly enabled).
- Automated bot / credential stuffer.

### Primary threats and current response

| Threat | Control | Residual risk |
| --- | --- | --- |
| Cross-tenant data access | `municipality_id` predicate plus record-level checks derived from session membership; 404 for other tenants' permits; two-tenant Playwright suite covers reads and selected writes | Coverage is targeted, not exhaustive; one missed predicate is still a breach |
| Broken object-level authorization | Applicants scoped to `municipality_id` and `applicant_user_id`; staff roles checked; auditors read-only; inspection requests now call `ensurePermitAccess` | New routes must keep calling the shared check; tests cover the known routes only |
| Credential stuffing | scrypt hashes, generic errors, rate limit on login (10/min/IP) | No MFA, no breached-password check, IP-based limits can be distributed |
| Session theft | HTTP-only, SameSite=Lax, `Secure` in production, 7-day TTL, revocation on password reset | No device binding, rotation, or absolute/idle split |
| CSRF | SameSite cookie plus `Origin` check on mutating API handlers | Origin check allows requests with no `Origin` header (non-browser clients) |
| SQL injection | Parameterised statements throughout; `LIKE` escaping helper | Raw SQL assembled in analytics with placeholders; review new queries |
| XSS | React escaping; no `dangerouslySetInnerHTML` found; no user HTML rendering | No CSP; third-party script policy absent |
| Malicious upload | MIME/signature validation for PDF/PNG/JPEG; private storage; path traversal checks | **No malware scanning**, no archive inspection, no size limit at the HTTP layer in the current tree, no image decompression-bomb defence |
| Prompt injection in documents | Pattern detection and a security notice; document text is never treated as instructions; assistant has no tool execution | Detection is heuristic; a novel injection can pass |
| SSRF | External requests only through configured adapters; URLs built from configuration | ArcGIS/Socrata/S3 not tested; no egress allowlist |
| Resource exhaustion | Rate limits on auth/search/assistant/evaluation; sequential job processing; model timeout | No request body limits beyond Next config; PDF parsing is synchronous and can block the event loop |
| Unauthorized data export | CSV analytics requires `analytics.read`; no bulk document export | No data-loss-prevention controls or export audit beyond route permission |
| Audit tampering | Hash chain detects edits; append-only application path | A database administrator can delete the chain; no external anchor |
| Secret leakage | `.env` gitignored; `.env.example` has no real values; no secrets in client bundles | Default `AUTH_SECRET` is public; console logs could capture more than intended if code changes |
| Supply chain | Pinned versions and committed lockfile | No SCA/SBOM/signature verification in CI |
| Availability | Single process, single SQLite writer | No HA, no tested backup/restore, no monitoring |

---

## 3. Controls implemented (with file references)

### Authentication

- `packages/auth/src/index.ts`: scrypt with random 16-byte salt, N=16384, r=8, p=1, 64-byte key; constant-time comparison;
  opaque token creation and SHA-256 hashing; permission helper.
- `apps/web/lib/auth.ts`: session lookup joins membership and municipality; role and tenant come from the database, not
  the cookie; cookie flags; session revocation; login audit event.
- `apps/web/app/api/v1/auth/*`: login, logout, signup, email verification, password reset. Login and signup are rate
  limited and origin-checked. Signup requires a valid municipality slug; it never creates staff.
- Password reset revokes all existing sessions for the user.

### Authorization and tenancy

- `packages/contracts/src/roles.ts`: eight roles, 42 permissions, explicit matrix, `homeRouteForRole`.
- `apps/web/lib/permits.ts`: `ensurePermitAccess` checks municipality, role, applicant ownership, status for applicant
  writes, auditor read-only; `transitionPermit` re-checks role and transition preconditions server-side.
- `apps/web/lib/api.ts`: `apiSession`, `requireApiPermission`, `assertSameOrigin`, `readJson` with Zod, rate limiting,
  `apiHandler` with request IDs and no-store responses.
- Queries use `municipality_id = ?`; applicant queries add `applicant_user_id = ?`. Search and notifications are scoped to
  the session user/tenant.

### Data protection

- `packages/integrations/src/storage.ts`: storage keys are validated against traversal and absolute paths; local root is
  outside the web root; files are never served statically.
- Document versions store SHA-256 checksums; `validateFileSignature` checks `%PDF-`, PNG, and JPEG magic bytes.
- `signStorageUrl` creates short-lived HMAC-signed URLs. The authenticated document file and page routes verify permit
  access and support pinned versions.
- `packages/integrations/src/crypto.ts`: AES-256-GCM with a scrypt-derived key for integration credentials. Key derives
  from `AUTH_SECRET`; production should use a managed KMS.
- Console email adapter writes to `data/outbox` and logs only recipient and subject, not body.

### AI and document safety

- `packages/document-intelligence/src/ai/provider.ts`: local provider sends nothing; external provider refuses tenant
  documents unless `AI_ALLOW_EXTERNAL_DOCUMENTS=true`; timeout via `AbortController`; capability probe.
- `packages/document-intelligence/src/review.ts`: citation gate, evidence validation, numeric-consistency check,
  supersession, idempotency by input hash.
- `packages/document-intelligence/src/assistant.ts`: prompt-injection patterns; citations required; abstention;
  no tools/actions.
- `packages/document-intelligence/src/pdf/extract.ts`: no OCR; scanned pages flagged; partial extraction warnings.

### Audit and operational

- `appendAuditEvent` / `verifyAuditChain` in `packages/database/src/repository.ts`: hash chain per tenant.
- Login, permit transitions, assignments, findings dispositions, correction notices, workflow saves/publishes/tests,
  evaluation runs, and signups append audit events.
- `rateLimit` in the repository uses a windowed counter table; login, signup, reset, search, assistant, and evaluation
  endpoints call it.
- Security headers in `apps/web/next.config.ts`: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`,
  `Permissions-Policy`; `poweredByHeader: false`; no-store on APIs.
- `no-store` on JSON responses and `force-dynamic` on authenticated layouts to avoid caching tenant data.

---

## 4. Gaps that block a municipal pilot

### Critical / high

1. **No independent security assessment or penetration test.** Required before real data.
2. **Authorization coverage is targeted, not exhaustive.** Two Playwright tests cover cross-tenant reads and selected
   writes (correction, transition, inspection request) with two tenants and a shared applicant. Every route still needs
   review, and there is no independent security assessment.
3. **No malware scanning or upload hardening at the HTTP boundary.** Signatures are not enough; add AV, size limits,
   content disarm, and per-tenant quotas.
4. **No support-access implementation.** Platform operators are blocked from tenant permits, but there is no audited,
   time-limited grant mechanism, and no test proving the restriction holds everywhere.
5. **No MFA or SSO.** Government staff accounts need at least MFA; procurement often requires SAML/OIDC.
6. **Default `AUTH_SECRET`.** Sessions and signed URLs are only as strong as this value. Enforce a strong secret at
   startup outside development.
7. **No CSP and limited browser hardening.** Add a tested Content-Security-Policy, HSTS at the edge, and a
   permission policy review.
8. **No retention/purge/legal-hold enforcement.** A records request or litigation hold cannot be honoured by the app.
9. **No backup automation or restore test.** SQLite and storage must be backed up together.
10. **No audit externalisation.** The chain is locally verifiable but deletable by a database administrator.

### Medium

- No optimistic concurrency on permit edits; two reviewers can overwrite each other.
- No file-download route wired to the signed URL helper.
- No request-size limits on JSON APIs; Next server-action limit is 25 MB but route handlers are separate.
- PDF parsing is synchronous and CPU-bound; a crafted file can block the event loop.
- No structured logging pipeline, alerting, or metrics; errors go to the server console.
- No dependency scanning or SBOM; no CI security gates.
- No secret rotation procedure.
- No session list/revoke-all UI (sessions are revoked on password reset only).
- No account lockout beyond rate limiting.
- No email verification enforcement before portal use (tokens exist, but login does not require verification).
- No CSRF token for non-browser clients; origin check is skipped when the header is absent.

---

## 5. Secure deployment checklist (future)

- [ ] TLS at the edge; HSTS; secure cookies; `APP_ORIGIN` set to the real origin.
- [ ] Strong, randomly generated `AUTH_SECRET` stored in a managed secret manager; rotation plan.
- [ ] Managed PostgreSQL or encrypted volume; encryption at rest; tested backups and restore.
- [ ] Private object storage with short-lived signed URLs and tenant-scoped prefixes.
- [ ] Separate worker process; queue with visibility timeouts and dead-letter handling.
- [ ] Centralised logs with PII redaction; alerts on auth failures, 5xx, job failures, audit verification failures.
- [ ] WAF/rate limiting at the edge in addition to application limits.
- [ ] Vulnerability scanning, dependency updates, SBOM, and signed builds.
- [ ] Incident-response runbook with contacts and breach-notification obligations.
- [ ] Data-processing agreement, subprocessor list, retention configuration, export and deletion procedures.
- [ ] Independent penetration test and remediation; accessibility audit.
- [ ] Support-access design with explicit grants, expiry, audit, and tenant notification.
- [ ] Load test document processing and review with representative files.

---

## 6. Incident response (outline)

1. **Detect and triage.** Identify affected tenants, records, and time window. Preserve logs and the audit chain.
2. **Contain.** Revoke sessions (password reset or direct revocation), disable the affected integration, rotate
   credentials, and isolate the host if needed.
3. **Assess.** Determine whether documents, personal data, or credentials were accessed. Check audit verification.
4. **Notify.** Follow contractual and legal obligations; the municipality owns the records and typically leads
   notification. Do not delay notification to finish analysis.
5. **Remediate.** Patch the cause, add a regression test, and re-verify tenant isolation.
6. **Review.** Write a post-incident report; update this document and the threat model.

There is no on-call rotation, monitoring, or legal contact list in this repository. A real deployment must establish
them.

---

## 7. Reporting a vulnerability

There is no public security contact or bug-bounty programme. For a pilot, agree a private disclosure channel with the
municipality and the vendor before handling real data. Do not test against production systems without written
authorisation.

---

## 8. Claims

CivicLayer does **not** claim SOC 2, ISO 27001, FedRAMP, StateRAMP, CJIS, HIPAA, or WCAG conformance. It does not claim
to be "secure" or "enterprise-grade." It claims to implement the controls listed above, with the gaps listed above. Any
statement to a customer must match this document.
