# Phase 8 — blockers

Each entry names the exact missing authorisation, credential, dataset, or review. None of these can be resolved by
writing more code.

## B8-01: No authorised municipal data or partner

Nothing has been received from a municipality. Every document, regulation, and permit in this repository is synthetic.
Consequences: no measured extraction or finding accuracy, no backtest of any rule against real submissions, and the
registry cannot move past `public_sources_identified`.

Needed: one participating department, a data-processing arrangement, and a written scope for synthetic-or-historical
documents.

## B8-02: No municipal code text or licence

No adopted code, ordinance, checklist, or fee schedule has been retrieved. Model codes are copyrighted; cities license
them from the publisher. The registry's `adoptedCode`, `localAmendments`, and `approvedSources` arrays are therefore
empty everywhere.

Needed: confirmation that the municipality (or its publisher licence) permits storing the text, plus the edition and
effective dates.

## B8-03: No hosted staging environment

The application runs on a laptop with SQLite and an in-process worker. There is no TLS endpoint, managed secrets,
object storage, queue, monitoring, or backup. Nothing is staging-verified, and no load or recovery exercise has been
possible.

Needed: an authorised hosting target and credentials. Until then every claim in this repository is local-only.

## B8-04: CI cannot run

`.github/workflows/ci.yml` exists but GitHub Actions has never executed on this account because of a billing block. Lint
and the browser suite are not enforced on push; verification depends on a person running commands.

Needed: restored Actions minutes, then adding lint and Playwright to the workflow.

## B8-05: No external model provider

`AI_PROVIDER=local`. The deterministic provider is the default and works offline. No hosted model has been called, so
there is no measured extraction accuracy, latency, cost, or failure rate for one, and no data-processing agreement for
sending tenant documents externally exists.

Needed: a provider key, a tenant-level authorisation, and a written basis for processing.

## B8-06: No independent security or accessibility assessment

No penetration test, dependency audit, axe run, keyboard sweep, screen-reader session, or load test has been performed.
No certification or conformance may be claimed. `docs/SECURITY.md` and the capability registry list this explicitly.

Needed: an assessor, or at minimum a scoped internal audit recorded under `docs/phase8/` with its method and coverage.

## B8-07: No OCR or CAD engine

Scanned pages without a text layer abstain, which is correct, but it bounds the addressable document set. Nothing in
this repository reads raster drawings, IFC, or DWG.

Needed: an OCR engine and a labelled page/image benchmark before any extraction claim.

## B8-08: Competitive research not yet run

The Phase 8 competitive cycle has no retrieved sources (see `RESEARCH.md`). This is a research gap rather than an
external blocker — it needs time and live pages, not permission.
