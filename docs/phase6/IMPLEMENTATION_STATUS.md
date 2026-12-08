# Phase 6 — implementation status

**Snapshot: 2026-12-08.** Phase 6 is a large brief: eight milestones spanning audit, intelligence
foundations, research, agent runtime, enterprise operations, product polish, infrastructure, and
customer readiness. This record covers what was actually done, and states plainly what was not
started. The tree wins over any claim in this file.

## 1. Milestone status

| Milestone | Status | Notes |
| --- | --- | --- |
| 1. Existing implementation verification | **Substantially complete** | Build, end-to-end suite, unit suite, benchmark, and data-path verification all run; two harness defects fixed; capability inventory written |
| 2. Intelligence foundations | Not started | Regulatory IR exists from Phase 5; evidence graph, document IR, and incremental analysis are absent |
| 3. Advanced technical research | Not started | No synthetic dataset generator, geometry module, or calibration study |
| 4. Reliable AI execution | Not started | Agent runtime, tool registry, action proposals, evaluation gates for models all absent |
| 5. Enterprise operations | Not started | Onboarding automation, integration reliability, collaborative review absent |
| 6. Product excellence | Partially advanced | One screen now shows evidence conditions; no broader UX audit |
| 7. Infrastructure maturity | Not started | No backups, failure injection, load test, or cost measurement |
| 8. Customer readiness | Not started | No pilot framework, commercial site, or discovery tooling |

Only Milestone 1 was attempted in this pass. Every later milestone remains open in
[`BACKLOG.md`](BACKLOG.md).

## 2. What Milestone 1 established

The point of the audit was to replace inherited claims with executed checks. Three results matter:

1. **The application is intact.** A production build succeeds and all seven end-to-end tests pass,
   including the full permit lifecycle, a correction cycle, four failure paths, and two tenant-isolation
   checks. Phase 5's schema and pipeline changes did not break it.
2. **The test harness was lying about coverage.** `vitest.config.ts` matched only `*.test.ts`, so any
   `.test.tsx` file was never executed while the suite still reported success. The alias and JSX runtime
   were also unconfigured. A component test that had never run now runs and passes.
3. **The intelligence layer is real but invisible.** 203 of 204 findings in the seeded database carry a
   structured determination (67 supported, 81 needing confirmation, 55 abstained). None of it reached a
   reviewer until this pass.

## 3. What was repaired or added

- `vitest.config.ts`: `{ts,tsx}` include, `@/` alias, automatic JSX runtime.
- `apps/web/lib/finding-uncertainty.ts`: defensive parser and plain-language labels for the stored
  determination. Malformed or legacy JSON returns `null` rather than throwing.
- `apps/web/components/review/finding-uncertainty-panel.tsx`: renders posture, unresolved conditions
  (blocking first), abstention reason, and resolving information, as text.
- Review workbench and review page: query `uncertainty_json`, parse it, and render the panel.
- Nine new tests across the parser and the panel.

No deterministic review behaviour changed in this phase, so the benchmark is unchanged at 47/47.

## 4. What this phase did not do

- No new intelligence capability. The evidence graph, document intermediate representation, incremental
  analysis, agent runtime, and tool registry are design notes in the brief, not code.
- No infrastructure work: no backups, no load testing, no cost measurement, no deployment.
- No security or accessibility assessment.
- No model provider was configured, so no AI capability beyond the deterministic local path was
  exercised.

## 5. Stopping condition for this pass

Work stopped at the end of Milestone 1 because the next tasks either need capability that does not
exist yet (a hosted target for staging verification, a provider for model evaluation, an authorised
pilot for real-world measurement) or are large enough to deserve their own verified cycle. The backlog
records them with acceptance criteria rather than leaving them as prose intentions.
