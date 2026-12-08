# Phase 8 — roadmap

Status legend: **done** (verified in this tree), **partial** (some verified component, not the whole milestone),
**not started**.

## Milestone 1 — repository verification

**Done.** Phase 7 baseline re-verified (lint 0, typecheck 0, 167 tests, build 0). One defect repaired in the review
orchestrator's rule-parsing diagnostic. The 27-test gap around `runPermitReview` is closed. No new tracking system
created: `phase7/CAPABILITY_REGISTRY.json` remains authoritative and this directory records only what changed.

## Milestone 2 — regulatory infrastructure

**Partial.**

| Item | State |
| --- | --- |
| Jurisdiction registry (structure, status ladder, nine WA entries, filters, disclosure) | done, research-only data |
| Regulatory inheritance (layers, overrides, effective dates, version pins, cycles, conflicts, provenance) | done and tested; not wired into the review path |
| Regulatory source monitoring (§8) | not started |
| Coverage analytics by jurisdiction and permit category (§9) | not started; only per-permit `reviewCoverage()` exists |
| Applicability improvements driven by inherited requirements | not started |

Next, in order: persist packages and make the fixture editable; wire `evaluateResolvedRequirement` behind a per-tenant
switch with a full-versus-resolved equivalence test; coverage analytics with a displayed denominator; then source
monitoring.

## Milestone 3 — permit intelligence

Not started in Phase 8. Existing pieces from earlier phases: deterministic rules with three-valued applicability,
evidence verification, review planning (unreachable from the UI), review pipeline, and the uncertainty panel.

Planned first: permit classification questionnaire and completeness engine, because both are deterministic and
measurable without a model.

## Milestone 4 — municipal adoption

Not started. The onboarding command center, configuration packages, integration studio, and the intelligence-overlay
deployment mode are all absent. Configuration export/import is the dependency for most of it.

## Milestone 5 — product excellence

Not started. The reviewer workspace exists; no usability benchmark, visual regression, or accessibility audit has been
run.

## Milestone 6 — reliability

Not started. Evaluation harness exists but is not wired to the staff screen; no held-out split, no load test, no restore
drill, no cost enforcement (`AI_MAX_COST_CENTS_PER_RUN` is recorded, not enforced).

## Milestone 7 — launch preparation

Not started. The GitHub Pages showcase is live and checked structurally; the commercial site, guided demonstration,
pilot materials, and customer-discovery infrastructure are outstanding. Competitive research belongs here and is not
yet done.

## Milestone 8 — future research

Not started. No experiment in the Phase 7 register (E7-01…E7-06) has been run.

## Standing priority rule

Security and core-workflow reliability outrank new capability. Nothing in this roadmap justifies deferring a P0 defect,
and no milestone above may be described as complete on the strength of a compiled route.
