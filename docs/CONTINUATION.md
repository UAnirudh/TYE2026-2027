# Continuation notes

This file is the short handover for the next person or agent. It records what is verified, what is not, and the
commands that reproduce the state. The dated snapshot in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) is the
authority; this file explains how to continue from it.

**Snapshot: 2026-12-10.** Working tree at the end of the lifecycle-simulation slice. The latest work is not committed
unless the log shows otherwise.

---

## 1. Start here

```bash
bun install
bun run verify:release        # lint, typecheck, unit, build, browser, benchmark, evaluation, static site
```

`verify:release` exits 0 only when every local gate passes. It prints external checks (hosted deployment, external AI,
independent accessibility and security review, load test) as BLOCKED or SKIPPED. Never report those as passed.

The demo runs offline:

```bash
./node_modules/.bin/tsx scripts/seed.ts
bun run dev                    # http://127.0.0.1:3000
```

Demo accounts and passwords are printed by the seed. They are synthetic. Do not commit `data/`.

## 2. What is verified

Recorded on 2026-12-10 on Windows 11 ARM64 with Node 24.22.3:

| Check | Result |
| --- | --- |
| `tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| ESLint | exit 0 |
| `vitest run` | 275 tests in 31 files, all passing |
| `verify:release` | exit 0: 9 gates passed, 0 failed, including 20 browser tests, the drawing benchmark, 47/47 local evaluation, and the static site; 7 external checks reported as not verified |
| 100-application simulation | 100 permits, 97 completed, 3 withdrawn, 0 integrity violations, exit 0 |
| 2,000-application simulation | 2,000 permits, 1,940 completed, 60 withdrawn, 41,832 audit events verified, 0 integrity violations, exit 0 |

The simulations are synthetic and local. They are not a municipal load test and not part of `verify:release`.

## 3. Where the important behaviour lives

| Concern | File |
| --- | --- |
| Permit lifecycle transitions and access | `packages/contracts/src/status.ts`, `apps/web/lib/permits.ts` |
| Review pipeline, citation and evidence gates | `packages/document-intelligence/src/review.ts`, `evidence-verification.ts` |
| Document ingestion (shared by HTTP and simulation) | `apps/web/lib/uploads.ts`, `packages/document-intelligence/src/process.ts` |
| Corrections, findings, inspections (shared services) | `apps/web/lib/review-workflow.ts` |
| Synthetic population and invariants | `apps/web/lib/simulation/population.ts`, `integrity.ts` |
| Lifecycle driver and CLI | `apps/web/lib/simulation/runner.ts`, `scripts/simulate-municipality.ts` |
| Release gates | `scripts/verify-release.mjs` |

Routes call the shared services. Do not duplicate a workflow inside a route; add it to the service and call it from
both the route and the simulator.

## 4. Invariants that must not be weakened

1. A person makes every legal decision. AI and rules produce findings, never approvals, denials, or issuance.
2. A confirmable finding needs an approved regulation section and an evidence version owned by the permit.
3. The audit chain is append-only. `verifyAuditChain` must stay green.
4. Every query and write is tenant-scoped. Cross-tenant access returns 404, not data.
5. An applicant cannot upload or submit outside the allowed statuses. Withdrawal is allowed during review.
6. `data/civiclayer.db`, storage, and the outbox are user data. Simulations must use their own directory.
7. `server-only` guards domain modules. Node scripts import them through `scripts/simulation/patch-server-only.cjs`;
   do not remove the guard from the modules.

## 5. Traps found the hard way

- Run the simulator through its npm script. It sets the isolated database, storage, and outbox paths before imports:

  ```bash
  bun run simulate:municipality -- --applications 100 --seed 20261210
  ```

- Playwright needs a prior production build and uses port 3210 with a fresh `data/e2e/`. It does not touch the demo
  database. `verify:release` handles both.
- `bun run typecheck` and a direct `tsc -p apps/web/tsconfig.json` can differ. Use the direct command when in doubt.
- The review pipeline caches by an input hash. A second identical run returns the first run, so a test that expects a
  new run must change an input (for example, add a document version).
- Timestamps have millisecond precision. Fast resubmission can tie, so resubmission checks use `>=`, not `>`.

## 6. Next work, in order

1. Carry one application from draft through correction to issuance in the browser. The current suite uses two.
2. Add failure paths: expired session, job retry exhaustion, and an integration failure visible to staff.
3. Measure the simulator at 2,000 applications after any change to the review or correction path. Keep it deterministic;
   a new scenario belongs in `population.ts` with a unit test.
4. Add an index or query fix only when a measured run shows the cost. The 2,000-application run is a measurement, not a
   benchmark.
5. Obtain authorised municipal data before making accuracy claims. The synthetic benchmarks do not substitute.

## 7. Blocked, not forgotten

- No authorised municipal data, external AI provider, hosted deployment, or independent assessment.
- GitHub Actions minutes are blocked, so Playwright is local only.
- The static showcase is a separate build, not the application. It proves no server capability.
