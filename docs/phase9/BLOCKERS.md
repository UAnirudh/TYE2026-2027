# Phase 9 — blockers

The Phase 8 blockers remain current; this file records additions and changes. None of these can be resolved by writing
more code.

## Carried forward

| ID | Blocker | Consequence |
| --- | --- | --- |
| B8-01 | No authorised municipal data or partner | No measured accuracy, no real completeness configuration, no pilot |
| B8-02 | No municipal code text or publisher licence | No real regulatory package; the only package is illustrative |
| B8-03 | No hosted staging environment | Every result is local-only; no deployment, restore, or load claim |
| B8-04 | GitHub Actions cannot run | CI does not enforce lint, unit tests, or Playwright on push |
| B8-05 | No external model provider | No hosted extraction, vision, latency, cost, or failure measurement |
| B8-06 | No independent security or accessibility assessment | No penetration test, axe run, screen-reader session, or conformance claim |
| B8-07 | No OCR or CAD engine | Scanned pages abstain; drawings are text-layer PDFs only |
| B8-08 | Competitive research not completed | No current market comparison; do not reuse old claims as current |

## New in Phase 9

### B9-01 — No machine identity for the standalone API

The completeness endpoint authenticates with the browser session cookie. There is no API key, OAuth client, service
account, developer sandbox tenant, quota, or billing identity. A real integration cannot be issued a credential yet.
Standalone evaluations now write one audit event with counts (basic usage evidence), but that is not a per-client meter
or quota.

Needed: an authentication design, key hashing and rotation, scoped permissions, per-client rate limits and usage
records, and an authorised sandbox tenant.

### B9-02 — No configuration version history

Completeness requirements are read from the current permit type row. The report records a fingerprint of the fields and
documents used, but there is no published configuration version, diff, approval, or rollback. A change to the row
changes future checks without a review record.

Needed: a configuration table with immutable published versions, an approval step, and a migration path for existing
rows.

### B9-03 — No applicant-facing use yet

The engine and API exist, but the apply wizard still uses the earlier submission checklist and the AI pre-check. A
resident does not see the completeness report before submitting.

Needed: a product decision on where the report appears, plain-language copy, a manual path that uncertain output cannot
block, and browser coverage of that path.

### B9-04 — No commercial surface or pilot package

There is no commercial website, capability-to-claim registry, pilot proposal generator, demonstration scenario set, or
readiness checklist. Creating them without a partner or measured outcome would produce unsupported marketing.

Needed: authorisation to build a commercial surface, verified capability data, and a target municipality for a scoped
pilot.
