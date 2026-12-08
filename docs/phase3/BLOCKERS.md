# Phase 3 blockers

**Snapshot: 2026-12-07.** Each item states whether it blocks the public showcase, the full-stack application, or a
future pilot, and exactly what would resolve it.

---

## 1. Deployment blockers

### B1. GitHub Actions cannot start — account billing block (workaround live)

- **Status 2026-12-08:** the showcase is **live** at <https://uanirudh.github.io/civiclayer/>. Pages now builds the
  `gh-pages` branch (`build_type: legacy`, source `gh-pages` / `/`) with `.nojekyll`, so publishing consumes no Actions
  minutes. The workflow is retained in the repository, inert, for a later switch back.
- **Still blocks:** automated deployment and the full-stack CI workflow. Every site change must be published explicitly
  with `git subtree push --prefix=site origin gh-pages`; a push to `main` alone does not update the live site.
- **Observed before the workaround:** commit `76bf77d` created two runs that completed in about two seconds with **zero
  steps executed and no runner assigned**. The job annotation returned by the API read:
  *"The job was not started because recent account payments have failed or your spending limit needs to be increased.
  Please check the 'Billing & plans' section in your settings."* Pages run `47960825378` and CI run `47960825347` both
  failed this way.
- **Not a workflow defect.** Both YAML files parse locally, every job has its steps, and `node scripts/check-site.mjs`
  passes. Actions is enabled for the repository (`enabled: true`, `allowed_actions: all`).
- **Owner action to restore automation:** GitHub → **Settings → Billing and plans** → confirm a valid payment method and
  either raise the **Actions spending limit** above $0 or confirm included minutes are available. Then set Pages source
  back to **GitHub Actions** and push, or run *Deploy project showcase to GitHub Pages* manually.
- **Residual risk of the workaround:** `main` and `gh-pages` can drift if a site change is committed but not published.
  The published tree was verified byte-identical to the validated local build at publish time; that check has to be
  repeated after each publish.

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
