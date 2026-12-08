# Phase 7 — blockers

Inherited blockers from [`docs/phase6/BLOCKERS.md`](../phase6/BLOCKERS.md) still apply. This file states what each one
prevents in Phase 7 and what would actually unblock it. None is a reason to fabricate a result.

| # | Blocker | What it prevents | Unblocks with |
| --- | --- | --- | --- |
| 1 | No hosted staging environment | Any `staging-verified` status; TLS sessions, object storage, worker behaviour on a real host; deployment smoke tests | An authorised hosting target and credentials. No service has been purchased. |
| 2 | GitHub Actions billing block | CI enforcement of lint, tests, and Playwright; the workflow exists but has never run on this account | Restored Actions minutes. Until then every gate is run manually and recorded per phase. |
| 3 | No model provider | External inference, model-accuracy, latency, and cost measurements; anything the local deterministic provider cannot do | A provider key supplied through the environment **and** tenant authorisation for external processing. |
| 4 | No authorised municipal data or partner | Real-world applicability and extraction accuracy, a genuine pilot, administrative time savings | A data-processing agreement and a partner with historical records. Not started; must not be simulated as if real. |
| 5 | No independent security or accessibility assessment | Any conformance or certification claim; pen-test, dependency audit, WCAG audit | An independent assessor. The team that wrote the code cannot close this. |
| 6 | Postgres path unexecuted and now documented as absent | A production database claim; concurrency and scale testing beyond SQLite | A target Postgres instance and a written, executed port. |
| 7 | No OCR or CAD/BIM engine | Scanned plan sets and native drawings; a large share of real submissions | An evaluated OCR/drawing pipeline with ground-truth tests. Do not claim OCR before it exists. |
| 8 | No documented pilot partner or procurement requirement source | Commercial-readiness claims beyond self-assessment; customer evidence registry entries | Authorised discovery interviews or public procurement documents, each recorded with a source and date. |

## Not blocked, and therefore the work to do next

The following need no external input and are the current priority:

- Orchestrator tests around `runPermitReview` (cache idempotency, supersession, confirmed-finding survival).
- A labelled applicability suite measuring false-applicable and false-not-applicable cases.
- Browser coverage for inspections, assignment, and the audit chain.
- Incremental review equivalence for changed documents.
- Wiring the existing evaluation harness to the staff evaluation screen.
