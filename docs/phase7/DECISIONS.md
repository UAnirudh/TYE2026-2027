# Phase 7 — decisions

Format follows the repository convention: decision, why, cost. Dates are decision dates.

## D7-1. The capability registry is authoritative

**Decision.** [`CAPABILITY_REGISTRY.json`](CAPABILITY_REGISTRY.json) is the source of truth for product status. Prose
trackers must agree with it; when they disagree, the registry wins until the code proves otherwise.

**Why.** Five phases of trackers drifted: the README still reported 35 tests and 7 browser tests after the suite had
grown to 140 and 8, and the schema claimed a Postgres translation that never existed. A machine-readable registry with
file paths and verification commands is harder to drift silently, and a reviewer can audit one entry at a time.

**Cost.** Every material change must update an entry. A registry that is not maintained becomes worse than prose
because it looks authoritative.

## D7-2. "Verified" means a command ran, not that the code looks complete

**Decision.** A capability is `verified` only when a test or scripted check exercised it on the recorded date, and the
command is stored with it. Code that compiles without a test is `implemented_untested`. Anything requiring a credential,
host, dataset, or authorisation this project does not have is `externally_blocked`.

**Why.** The brief's central demand is to stop blurring implementation with validation. The registry makes the
distinction mechanical rather than a matter of tone.

**Cost.** The honest classification is unflattering: 14 of 46 capabilities are only partially verified and 6 are
implemented but untested. That is the point.

## D7-3. Lint is restored with Next's rules, and `verify` enforces it

**Decision.** Add `.eslintrc.json` extending `next/core-web-vitals`, disable `@next/next/no-html-link-for-pages` (it
requires a Pages Router directory this app-router project does not have), and include lint in `bun run verify`.

**Why.** The lint command had been broken since it was added: no config file existed, so it failed before parsing a
file. With the config in place the tree had only two unescaped-entity errors and one genuine hook-dependency warning.
Fixing those three was cheaper than documenting a broken gate.

**Cost.** The rule set is the framework default, not a custom policy; there is no import-boundary rule preventing a
client component from reaching server modules. That remains a task, not a solved problem.

## D7-4. The schema header now states that no Postgres path exists

**Decision.** Replace the schema's claim that a Postgres translation lives in `infrastructure/migrations/postgres/` with
a statement that SQLite is the only implementation. Update ADR-002 from "known defect to be fixed" to "corrected".

**Why.** ADR-002 already identified the header as false. A comment that promises a production database path is the kind
of claim a technical reviewer checks first; leaving it in place would have been knowingly misleading.

**Cost.** None. The honest statement is less impressive and more useful.

## D7-5. The same-origin invariant is enforced by a route-tree test

**Decision.** `apps/web/lib/api-mutation-security.test.ts` walks `app/api`, finds every file exporting POST, PATCH, PUT,
or DELETE, and fails if the file does not call `assertSameOrigin`. It asserts the route and mutating-handler counts so a
broken walk cannot pass vacuously.

**Why.** A security invariant that depends on every future author remembering a line is not an invariant. The test
converts a one-time audit into a regression gate. It is textual, not a request-level CSRF test, and is labelled that
way.

**Cost.** It can be fooled by a comment mentioning `assertSameOrigin`; it does not prove the check is reached on every
path. A request-level test remains necessary.

## D7-6. The evaluation package stays and gets wired, not deleted

**Decision.** Keep `packages/evaluation`. It is the implementation behind `scripts/evaluate.ts` (47/47 deterministic
benchmark) even though the staff evaluations screen reads seeded rows instead.

**Why.** It is the only measured benchmark in the repository and the natural foundation for the Phase 7 reliability
dashboard. Deleting it would reduce the test count and remove evidence, not debt.

**Cost.** Two evaluation surfaces exist until the screen is wired to the harness. That duplication must be closed in
Milestone 3, not forgotten.

## D7-7. Synthetic results stay labelled synthetic

**Decision.** No accuracy, cost, latency, or customer-outcome claim is entered in Phase 7 documentation unless the
measurement ran in this repository, and synthetic measurements are never presented as real-world performance.

**Why.** The 47/47 benchmark measures deterministic components against authored fixtures. It says nothing about a real
plan set or a real code. Presenting it otherwise would be the exact failure mode the brief warns about.

**Cost.** Phase 7 reports will look weaker than marketing pages from competitors that publish unqualified accuracy
claims. Those claims are theirs to defend; ours must be ours.
