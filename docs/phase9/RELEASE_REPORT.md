# Phase 9 — release report

**Date: 2026-12-09. Commit `5bc9450`. Scope: one verified vertical slice, not a commercial launch.**

## 1. Starting repository state

- Commit `ffb33ce`, clean working tree.
- Phase 8 Milestones 1–2 recorded: jurisdiction registry (research only), regulatory inheritance resolver, review
  orchestrator tests, `/staff/jurisdictions`.
- 167 unit tests in 20 files, 8 Playwright tests, production build passing.
- No deployment, authorised municipal data, external model, or security assessment.

## 2. Tasks completed

- Deterministic application-completeness engine with conditional requirements and effective windows.
- Persisted completeness checks with a unique fingerprint and audit event.
- Tenant-scoped permit completeness API and a standalone evaluation API.
- Staff completeness panel with a working run action and source/limitation display.
- A conditional required-field example in the seeded configuration.
- Phase 9 trackers and an updated capability registry.
- README test-count correction (the previous text still claimed 138 tests in 17 files).

## 3. Features repaired

- Fixed the README's stale test counts (138/17 → the measured 218/23).
- The engine tests exposed a real design defect during development: a conditional requirement with `required: false`
  was treated as satisfied when its condition became true. The engine now treats a true condition as making the field
  required, and a test covers it.
- Unit comparison originally treated `sq ft` and `sqft` as different units and refused a valid comparison. Units are
  now normalised by meaning; `ft` and `m` still refuse.
- The independent audit reproduced three wrong-result paths, all now fixed and tested: duplicate document facts were
  resolved by row order, numeric conditions compared `"2.0"` with `2` as text, and a stored report stayed green after
  its inputs changed.
- An empty configuration returned `complete` with 0/0. It now returns `configuration_invalid`.
- The permit overview checklist treated a queued document as present while the completeness engine did not. It now
  requires a current, processed version and labels processing and failure states.
- Citation URLs are rendered only when they are `http:` or `https:`, ahead of citations becoming configurable.
- A second audit found that the input fingerprint depended on database row order for facts and documents. Both are now
  sorted canonically before hashing, so a reordered read does not mark a stored report stale. A failed document now shows
  a danger state instead of "Processing", and the standalone endpoint's note now names the audit event instead of saying
  that nothing was stored.
- The stored summary columns are now read by a small recent-check history on the panel, rather than written and ignored.
- A third review found the overview checklist chose one document per category while the engine accepts any ready current
  version, and the fingerprint sort depended on host locale. The checklist now uses a tested per-category reducer, and
  sorting is by code unit. The standalone note now says that identical results require the same payload and `asOf`.

## 4. New functionality

| Capability | Where |
| --- | --- |
| Completeness evaluation | `packages/rules-engine/src/completeness.ts` |
| Stored checks and configuration assembly | `apps/web/lib/completeness.ts`, `completeness_checks` table |
| Stored-report API | `apps/web/app/api/v1/permits/[id]/completeness/route.ts` |
| Standalone API | `apps/web/app/api/v1/completeness/evaluate/route.ts` |
| Staff panel with stale-input detection | `apps/web/components/permits/completeness-panel.tsx`, `completeness-runner.tsx` |
| Permit tab and header badge | `apps/web/app/staff/permits/[permitId]/page.tsx` |

## 5. Technical debt removed

- One stale, misleading documentation claim (test counts).
- No duplicated completeness logic between web and API: both call the same library.
- Configuration parsing is validated with Zod at the boundary; invalid configuration produces a named error instead of a
  partial report.

## 6. AI evaluation results

None. The new capability is deliberately non-AI and deterministic. No model was called, no accuracy figure was
produced, and no AI benchmark was run.

## 7. Document processing results

None added. The completeness engine consumes existing extracted fields and document processing status. No new OCR,
vision, geometry, or extraction experiment was performed.

## 8. Regulatory intelligence improvements

None. In particular, the inheritance resolver is still not wired into the review path, and no real jurisdiction package
exists. The completeness report cites permit-type configuration as its source and says so; it does not manufacture a
legal citation.

## 9. Onboarding improvements

One small step: a new permit type's existing form and required-document configuration now produces a completeness check
without custom code. There is still no onboarding checklist, template, import, validation lab, or configuration
versioning, and no measured onboarding effort.

## 10. Integration status

- Two session-authenticated HTTP endpoints exist for completeness.
- No API key, OAuth client, service account, webhook, adapter, or external system was connected.
- No integration was tested against a sandbox or production municipal system.
- The standalone endpoint is the first reusable capability surface, but it is not yet a developer product.

## 11. Performance measurements

- Unit suite: 218 tests.
- Browser suite: 11 tests in 26.5 s against a fresh seed and production build.
- Completeness evaluation is synchronous and in-memory; no separate latency benchmark was run.
- No load, concurrency, large-document, or database-scale measurement was made.

## 12. Security findings

- The new endpoints resolve the tenant from the session, call `ensurePermitAccess`, use same-origin checks, and apply
  rate limits. The standalone evaluation writes an audit event with counts only.
- A browser/API test proves another municipality's permit type returns 404 and an applicant cannot call the standalone
  evaluator.
- Auditors are read-only on the permit endpoint.
- No independent penetration test was performed. The standalone API still relies on a session cookie, and there is no
  API-key lifecycle.

## 13. Accessibility findings

No audit was performed. The new panel uses semantic headings, a description list for metrics, text status labels in
addition to badges, and an alert role for errors. That is implementation intent, not a conformance claim. Keyboard and
screen-reader behaviour was not independently verified.

## 14. Infrastructure costs

No paid service was used. All work ran locally on the existing SQLite database. No current hosting quote was obtained,
and no cost model was built.

## 15. Verified deployment URLs

None. Nothing was deployed. The only public URL remains the existing GitHub Pages showcase,
`https://uanirudh.github.io/civiclayer/`, which was not changed or re-verified in this session.

## 16. Remaining blockers

- No authorised municipal data, partner, or pilot.
- No hosted staging environment or CI execution.
- No external model provider, OCR, or CAD engine.
- No machine identity for the standalone API.
- No configuration version history.
- No independent security, accessibility, load, or recovery assessment.

## 17. Pilot readiness

**Not pilot-ready.** The completeness capability is demonstrable on synthetic data, but it has no real municipal
configuration, no measured accuracy against a municipal baseline, no data-processing arrangement, no machine
authentication, and no deployment.

## 18. Commercial readiness

**Not commercially ready.** There is no commercial website, capability-claim registry, pilot package, pricing, support
process, or reference customer. No claim of production readiness should be made.

## 19. Research findings

None new. See [`RESEARCH.md`](RESEARCH.md). Previous market documents are historical and must not be presented as
current.

## 20. Highest-priority next tasks

1. Surface the completeness report in the applicant wizard before submission, with a manual alternative.
2. Persist jurisdiction packages and add an administrator editor.
3. Wire inherited requirements into the review pipeline behind a per-tenant switch, gated by an equivalence test.
4. Add configuration versioning, diff, and approval before activation.
5. Add a scoped machine identity and developer sandbox for the standalone API.

## Recommendation for the next session

Continue the same slice rather than widening it: connect completeness to the applicant journey and establish
configuration versioning. Both make the capability more trustworthy without requiring a customer, a paid service, or a
deployment. Do not start the commercial website or pilot materials until a real partner and measured results exist.
