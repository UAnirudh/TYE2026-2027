# Phase 3 blockers

**Snapshot: 2026-12-07.** Each item states whether it blocks the public showcase, the full-stack application, or a
future pilot, and exactly what would resolve it.

---

## 1. Deployment blockers

### B1. GitHub Pages has never been verified for this repository

- **Blocks:** the claim "the showcase is live".
- **Observed:** `https://uanirudh.github.io/civiclayer/` returned HTTP 404 and the repository API returned 404 without
  authentication, which is consistent with a private repository and no published Pages site.
- **Why it may fail:** Pages on a private repository requires an account capability that is plan-dependent, and the
  workflow needs Pages enabled with **GitHub Actions** as the source and a permitted `github-pages` environment.
- **Residual action if the workflow fails:** the repository owner must enable Pages for the repository (Settings →
  Pages → Source: GitHub Actions) and confirm the plan allows Pages on a private repository. If it does not, publish
  from a public repository containing only `site/`, or add a staging host.
- **Not a blocker for:** local verification, which passed.

### B2. No GitHub CLI or token on the audit machine

- **Blocks:** reading workflow runs and deployment status programmatically.
- **Residual action:** the workflow run and its logs must be inspected in the GitHub UI, or a token with `repo` and
  `pages` scope must be provided to the environment.

### B3. Push authorisation is unconfirmed

- **Blocks:** publishing.
- **Note:** the remote is reachable and `git ls-remote` succeeds using the machine's stored credentials, but a push was
  not attempted before this document was written.

## 2. Product blockers (unchanged by Phase 3)

### B4. No authorised municipal data or measured accuracy

Every regulation and drawing is synthetic. There is no reviewer-agreement study and no accuracy figure on real
applications. This blocks any claim of validated performance.

### B5. No independent security or accessibility assessment

No penetration test, SAST/DAST, dependency scanning, axe run, or screen-reader test. No certification exists and none
may be claimed.

### B6. SQLite and the in-process job runner are single-node choices

Concurrency, large-document behaviour, and recovery after a crash are unmeasured. A production host requires a managed
database and a separately supervised worker.

### B7. No automated test for the static demonstration

The public demo is the highest-visibility artefact and has no browser test. Regressions would be found by hand.

### B8. The full-stack application is not deployed

It runs on a developer machine. There is no staging environment, no container image, and no health endpoint.

## 3. Research blockers

### B9. Hosting prices and student offers change frequently

The comparison in [`../deployment/PRODUCTION_HOSTING_COMPARISON.md`](../deployment/PRODUCTION_HOSTING_COMPARISON.md)
records retrieval dates and sources. The DigitalOcean student credit was withdrawn in 2026 and expired on 1 August 2026;
older guides that recommend it are wrong. Re-check before committing money.

### B10. No paid infrastructure may be purchased in this phase

No subscription was created, no card was entered, and no hosted backend was provisioned. Recommendations are plans, not
purchases.

## 4. Non-blockers, recorded to prevent confusion

- The showcase is intentionally dependency-free; the absence of a bundler is a decision, not a missing piece.
- The demonstration's state is intentionally `localStorage`-only. That is correct for a public demo and wrong for
  government records.
- The Next.js marketing routes and the static showcase are separate surfaces. They duplicate messaging by design, since
  the Next.js app cannot be published to Pages.
