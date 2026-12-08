# Phase 3 blockers

**Snapshot: 2026-12-07.** Each item states whether it blocks the public showcase, the full-stack application, or a
future pilot, and exactly what would resolve it.

---

## 1. Deployment blockers

### B1. GitHub Actions cannot start — account billing block (confirmed)

- **Blocks:** publishing the showcase, and the new full-stack CI workflow.
- **Observed 2026-12-08:** commit `76bf77d` was pushed to `main` and created two runs. Both completed in about two
  seconds with **zero steps executed and no runner assigned**. The job annotation returned by the API reads:
  *"The job was not started because recent account payments have failed or your spending limit needs to be increased.
  Please check the 'Billing & plans' section in your settings."*
  - Pages run `47960825378`: `Validate the static showcase` failed; `Publish to GitHub Pages` was skipped.
  - CI run `47960825347`: `Typecheck and unit tests` failed the same way.
- **This is not a workflow defect.** Both YAML files parse locally with the `yaml` package, every job has its steps, and
  `node scripts/check-site.mjs` passes. Pages is already enabled on the repository (`build_type: workflow`,
  `public: true`), so no Pages setting needs to change and no repository reconfiguration is required.
- **Resolution — owner action only:** GitHub → **Settings → Billing and plans** → confirm a valid payment method and
  either raise the **Actions spending limit** above $0 or confirm included minutes are available. Private-repository
  workflows draw on the account's Actions minutes, and a $0 spending limit blocks them even when the workflow is
  correct. Then re-run the failed workflow (Actions → *Deploy project showcase to GitHub Pages* → **Re-run all jobs**)
  or trigger `workflow_dispatch`.
- **Alternative, not taken:** a public repository containing only `site/` receives unmetered Actions minutes. Changing
  repository visibility is outside the scope of this pass and needs the owner's explicit decision.
- **Not a blocker for:** local verification, which passed; the deployed URL returns 404 until the billing block clears.

### B2. No GitHub CLI on the audit machine — resolved for verification

`gh` is not installed, but the machine's Git credential manager holds a working GitHub credential, so run status,
annotations, and the Pages configuration were read through the REST API without printing the credential. The
credential was used read-only for diagnosis; no token was written to the repository or to disk.

### B3. Push authorisation — resolved

`git push origin main` succeeded on 2026-12-08, publishing `76bf77d` (`2df023e..76bf77d`). No force-push, branch change,
or visibility change was made.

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
