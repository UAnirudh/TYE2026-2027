# Phase 2 security audit

**Captured: 2026-12-07. Scope: repository code, configuration, and schema.** No penetration test, dependency scan,
malware scan, or runtime exploitation was performed. This is a structured threat model and control review, not an
attestation. CivicLayer claims **no** certification, authorization, or legal compliance.

**Post-capture update (current state):** a two-tenant Playwright suite now covers cross-tenant reads and selected
writes, including a shared applicant and staff-notification scoping. It is targeted, not an every-route matrix; H-1's
recommendation for exhaustive coverage and a CI gate still stands.

---

## 1. Assets and actors

| Asset | Sensitivity | Where it lives |
| --- | --- | --- |
| Permit applications, addresses, applicant contact data | PII / property data | SQLite, UI, exports |
| Uploaded plans and documents | Often confidential; may contain PII | Local filesystem (`data/storage`) |
| Reviewer decisions, correction notices, official status | Legal record | SQLite, audit log |
| Audit trail | Integrity-critical | SQLite hash chain |
| Session tokens, password hashes, reset tokens | Authentication secrets | Cookie (token), SQLite (hashes) |
| Integration credentials | High | Not yet stored; AES-GCM helper exists |
| AI prompts and outputs | May contain document text | Process memory; agent execution rows |

Actors: anonymous visitor; applicant; authenticated staff (technician, reviewer, manager, inspector, administrator,
auditor); CivicLayer platform operator; malicious document author; curious or malicious insider; automated scanner.

Trust boundaries: browser ↔ Next server; Next server ↔ SQLite/filesystem; Next server ↔ external AI provider (opt-in);
Next server ↔ external integration adapters (not enabled); CivicLayer operator ↔ tenant data (must be mediated by a
support grant that does not yet exist).

---

## 2. Control status

| Control | Status | Evidence / gap |
| --- | --- | --- |
| Password hashing | Implemented | scrypt, per-password salt, 64-byte key |
| Session token storage | Implemented | 32 random bytes; SHA-256 hash only; HTTP-only cookie |
| Cookie flags | Implemented | SameSite=Lax; `Secure` only when `NODE_ENV=production`; 7-day TTL |
| CSRF protection | Partial | Origin/Host comparison on mutations; no token; requests without `Origin` are allowed; SameSite=Lax mitigates |
| SQL injection | Implemented | Parameterised queries; ORDER BY whitelist; fixed table lists |
| XSS | Partial | React escaping; no `dangerouslySetInnerHTML` found; **no CSP** |
| Tenant isolation | Code-enforced, untested | `municipality_id` predicates + `ensurePermitAccess`; no automated matrix |
| Role-based access | Implemented | 8 roles, 42 permissions, API re-checks |
| IDOR | Partial | Permit access re-checked; document/file routes not yet present; future routes must repeat the check |
| Rate limiting | Partial | In-memory per process for auth/search/expensive routes; resets on restart; no distributed limit |
| Upload validation | Partial | PDF/PNG/JPEG signature checks in processing; route-level size/MIME policy not yet implemented |
| Malware scanning | Not implemented | No ClamAV/AV, no sandbox; PDF parser runs in-process |
| Storage authorisation | Partial | Private local root, key allowlist, path traversal checks; signed URL helper exists but no serving route |
| Encryption at rest | Partial | Disk-level only; documents are plaintext files; integration credential helper AES-256-GCM |
| Encryption in transit | Deployment-dependent | No TLS in local dev; HSTS not set; production must terminate TLS |
| Secret management | Weak | `AUTH_SECRET` has an insecure example value; no startup validation; `.env` gitignored |
| MFA | Not implemented | — |
| SSO (OIDC/SAML/SCIM) | Not implemented | — |
| Session management UI | Not implemented | No list/revoke devices; logout revokes current session; reset revokes all |
| Support access grants | Not implemented | `support.access` permission exists; no time-limited, audited grant |
| Audit integrity | Partial | Per-tenant SHA-256 chain; no external anchor or signing key |
| Retention / legal hold | Fields only | No enforcement, no deletion workflow, no hold checks |
| Backups / restore | Not implemented | No schedule, no restore test, no offsite copy |
| Malware/content security policy | Not implemented | No CSP, no `frame-ancestors`, no HSTS |
| Dependency scanning | Not implemented | No SCA, no lockfile audit in CI |
| Logging hygiene | Partial | Document bodies not logged; `console.error(error)` may log SQL/paths; no redaction policy |
| Error handling | Implemented | Generic API errors with request IDs; stack logged server-side |
| Vulnerability disclosure | Not implemented | No policy or contact |
| Privacy notice / DPA / subprocessors | Not implemented | Required before a pilot |
| Penetration test | Not performed | Required before production |

---

## 3. Findings

### High

**H-1. No automated tenant-isolation verification.** Isolation relies on every query carrying `municipality_id` and every
record being re-checked. A single omitted predicate in a new route leaks another city's permit or document. There is no
test matrix that signs in as tenant A and requests tenant B's IDs. This is the highest-risk gap because Phase 2 adds
routes quickly. *Remediation:* a reusable `withTenant` query helper is not enough; add cross-tenant tests for every
resource family and a CI gate.

**H-2. Documents are not malware-scanned and parsing is in-process.** A crafted PDF can exhaust CPU/memory or exploit the
custom parser. Signature checks are not a security control. *Remediation:* sandbox/size/time limits, a vetted parser,
AV scanning, quarantine state, and worker isolation before accepting real uploads.

**H-3. No MFA and no SSO.** A stolen staff password yields full role capabilities. Government procurement commonly
requires MFA and often SSO. *Remediation:* TOTP/WebAuthn, enforced for staff roles; OIDC/SAML later.

**H-4. Retention and legal hold are not enforced.** `retention_years` and `legal_hold` exist on tenant settings, but
nothing prevents deletion or enforces a hold. Public-records obligations cannot be met by configuration alone.
*Remediation:* deletion service that checks holds, documented schedule, export/retention tests.

**H-5. No content security policy or HSTS.** The configuration sets `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options: SAMEORIGIN`, and a Permissions-Policy; it does not set CSP, HSTS, or `frame-ancestors`. Any future
HTML injection has a larger blast radius, and same-origin framing is allowed. *Remediation:* nonce-based CSP in Next
middleware, `frame-ancestors 'none'`, HSTS in production, and a report-only rollout.

### Medium

**M-1. CSRF protection is origin-only.** `assertSameOrigin` returns without error when `Origin` is absent. Browsers send
`Origin` on cross-site POSTs, and SameSite=Lax blocks most cross-site cookies, but non-browser clients and older agents
need a token or strict rejection of missing Origin for cookie-authenticated mutations.

**M-2. Rate limiting is per-process and in-memory.** Restarting resets counters; multiple instances multiply the limit.
Login brute force is slowed, not prevented. No lockout or alert on repeated failures.

**M-3. Account enumeration.** Signup returns a distinct `email_in_use` error; login may show a timing difference because
password verification only runs for existing users. Low direct impact, relevant to phishing and privacy.

**M-4. Development secrets leak in API responses when `NODE_ENV` is misconfigured.** Signup returns a verification URL
and password-reset returns a reset token when `NODE_ENV !== "production"`. A staging deployment with the wrong env would
expose account-takeover tokens. Gate on an explicit flag, not `NODE_ENV`.

**M-5. Email verification is not enforced.** Users can operate with `email_verified_at = NULL`; password reset to an
unverified address is possible. Decide policy and enforce it for staff invitations.

**M-6. Audit chain is unkeyed and local.** Anyone with write access can recompute hashes. It detects accidental edits, not
a determined insider. *Remediation:* sign batches with a key held outside the database and ship digests to an append-only
sink.

**M-7. Platform support access has no grant model.** The platform operator is blocked from tenant records by
`ensurePermitAccess`, which is good, but a future route that forgets that call would expose data. There is no auditable,
time-limited grant or tenant approval.

**M-8. Sensitive fields are logged via generic error logging.** `console.error(error)` can include SQL text and parameter
values depending on the driver error. Establish structured logging with a redaction allowlist; never log document text,
tokens, passwords, or applicant PII.

**M-9. No upload size policy at the route layer.** Next server actions allow 25 MB, but route handlers must enforce their
own limit; the pending document upload endpoint must reject oversized bodies before buffering.

**M-10. Session lifetime and re-authentication.** Seven days is long for a system that can issue permits; there is no
step-up authentication for approvals or exports, and no session rotation after privilege changes.

### Low / informational

- `X-Frame-Options: SAMEORIGIN` permits same-origin framing; prefer `DENY`/`frame-ancestors 'none'` unless a feature
  needs it.
- Permissions-Policy allows camera and geolocation to self. Useful for future inspections, but should be route-scoped
  once those features exist.
- No CORS headers is the right default; do not add a wildcard.
- No `dangerouslySetInnerHTML`; keep it that way. Any Markdown rendering added later must be sanitised.
- Local storage key validation and traversal checks are solid.
- Error responses are generic and carry request IDs; retain this pattern.
- `.gitignore` correctly excludes `.env`, `data/`, databases, logs, and Playwright output.
- No license file; not security, but a release blocker.

---

## 4. OWASP Top 10 mapping (2021)

| Category | Assessment |
| --- | --- |
| A01 Broken access control | Code-level checks good; **unverified by tests**; support access and future file routes are risks |
| A02 Cryptographic failures | scrypt and hashed tokens good; no encryption at rest for documents; default secret |
| A03 Injection | Parameterised SQL; React escaping; no CSP; prompt injection partially mitigated |
| A04 Insecure design | Human-authority design is strong; retention, support access, and review coverage are under-designed |
| A05 Security misconfiguration | No CSP/HSTS; env flags; no secret validation; loose dev token responses |
| A06 Vulnerable components | Not scanned |
| A07 Identification/authentication failures | No MFA/SSO; per-process rate limits; verification not enforced |
| A08 Software/data integrity | Checksums and immutable versions exist; audit chain local; no signed releases |
| A09 Logging/monitoring failures | Audit events good; no alerting, metrics, or structured redaction |
| A10 SSRF | No user-controlled URL fetch endpoint found; adapters use configured endpoints |

---

## 5. AI-specific threats

| Threat | Current mitigation | Residual risk |
| --- | --- | --- |
| Prompt injection inside documents | Regex detection, explicit notice, system instruction boundary, no tool execution from model output | External models still receive the text; detection is phrase-based and bypassable |
| Fabricated citation | Citation gate requires an approved section; explanation numbers must exist in evidence | Rule/section mapping errors remain possible |
| Hallucinated measurement | Extracted values require page/excerpt/bbox; missing evidence causes abstention | Wrong but existing bbox could still mislead a reviewer |
| Sensitive data sent externally | Default local provider; double authorisation flag; capability probe | No per-document classification, redaction, or DPA |
| Model training on tenant data | No training path; no fine-tuning | Vendor terms unverified for any external provider |
| Autonomous action | AI has no permit-transition path; workflow approvals pause | Future automation could introduce one; keep the invariant test |
| Confidence misrepresentation | UI uses verification/quality labels, not probabilities | Some pages may still imply confidence; audit copy |
| Cost/resource exhaustion | Job loop sequential; retries capped | No enforced token/cost budget; large prompts possible |

**Position for procurement:** AI is advisory, human decisions are enforced in code, every finding is expected to carry a
citation and evidence, and local inference is available. **Do not claim** that prompt injection is solved, that
hallucination is eliminated, or that the system is "compliant" with NIST AI RMF; it is informed by the framework.

---

## 6. Incident response outline (not yet an operational playbook)

1. **Detect:** auth failures, job failures, audit chain verification, unusual export volume, AI provider errors.
2. **Contain:** revoke sessions and integration credentials; disable external AI flag; isolate tenant storage.
3. **Assess:** identify tenants, records, documents, and time window; preserve logs and audit chain; do not delete.
4. **Notify:** follow contractual and statutory obligations with counsel; do not promise notification timelines.
5. **Recover:** restore from backup (procedure does not yet exist), rotate secrets, re-run verification.
6. **Learn:** written post-incident review; add a regression test; update this document.

Before a pilot this needs named roles, contact paths, retention of security logs, and a tested restore.

---

## 7. Required before an authorised pilot

1. Cross-tenant and privilege-escalation test suite, run in CI.
2. MFA for staff and session management.
3. CSP/HSTS and a secret-validation startup check.
4. Malware scanning and sandboxed parsing for uploads.
5. Retention/legal-hold enforcement and export controls.
6. Support-access grants with tenant approval and audit.
7. Backup/restore tested; incident response contacts agreed.
8. Privacy notice, DPA, subprocessor list, and AI data-flow disclosure.
9. Independent penetration test and accessibility audit (VPAT/ACR).
10. Documented threat model review with the city's security team.
