# Phase 8 — implementation status

**Snapshot: 2026-12-08, Milestone 1 (repository verification) and the first part of Milestone 2 (regulatory
infrastructure).** The authoritative capability list remains
[`phase7/CAPABILITY_REGISTRY.json`](../phase7/CAPABILITY_REGISTRY.json); this document records what changed after it.

Everything below was run on Windows 11 ARM64 with Node 24.22.3 against this working tree. Nothing was deployed. No
municipality, dataset, customer, or partner was contacted, and no hosted staging environment exists.

## 1. What was verified before anything was added

| Check | Command | Result |
| --- | --- | --- |
| Lint | `bun run lint` | exit 0 |
| Typecheck | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| Unit + component tests | `node ./node_modules/vitest/vitest.mjs run` | 167 passed in 20 files |
| Production build | `bun run build` | exit 0; `/staff/jurisdictions` is a dynamic route at 150 kB first load |
| Browser suite | `./node_modules/.bin/playwright test` | not re-run this milestone (requires a prior build and the isolated runner); last recorded run: 8 passed, 27.3 s |

The Phase 7 baseline (registry, lint gate, same-origin regression guard, corrected counts) was intact, so no repair was
needed before starting.

## 2. Repaired: the review pipeline reported malformed rules as "missing messages"

`packages/document-intelligence/src/review.ts` wrapped `parseJson` in a `try/catch` to report an unparseable rule
definition. `parseJson` never throws — it returns a fallback — so the branch was unreachable and an administrator with a
malformed `logic_json` was told the rule was "missing pass/fail messages". The pipeline still refused to evaluate the
rule, so no incorrect finding was produced, but the diagnostic pointed at the wrong thing.

`parseRuleLogic()` now parses explicitly and returns `null` on invalid JSON, and the skip reason is
`"Rule configuration is not valid JSON."` A valid-but-empty `{}` still reports missing messages. Both cases have a test.

## 3. Added: orchestrator tests for the review pipeline (the CL6-003 gap)

`packages/document-intelligence/src/review.test.ts` builds a throwaway in-memory database
(`useInMemoryDb()` from `@civiclayer/database`) with one municipality, property, permit type, permit, approved
regulation section, one compliance rule, and one processed document, then exercises the pipeline's contract:

| Test | Invariant |
| --- | --- |
| one run and one actionable finding | A first run records exactly one completed run; an absent document is `missing_information` and **not** `verified` |
| cached second call | Identical inputs return the same `runId` and finding ids; no new rows |
| changed document | A new document version changes the input hash, produces a second run, and supersedes the pending finding |
| confirmed finding | A reviewer-confirmed finding survives the re-run with `superseded_at` null |
| unapproved regulation | No finding is emitted; the rule is recorded as skipped with the status reason |
| not-yet-effective regulation | No finding is emitted; the skip reason names the effective date |
| invalid JSON | The rule is skipped as invalid JSON, not guessed |
| parsed but empty logic | The rule is skipped for missing messages |
| missing permit | The call rejects rather than returning an empty result |

This closes the "no unit test of its own" gap recorded for `CAP-AI-03`.

## 4. Added: regulatory inheritance engine (Milestone 2, §7 of the brief)

`packages/rules-engine/src/inheritance.ts` resolves a jurisdiction's regulatory layers into one effective requirement
set for a permit on a submission date. It is pure, synchronous, and dependency-free.

Behaviour, each covered by a test in `inheritance.test.ts` (18 tests):

- **No precedence policy, no answer.** Without an approved policy the result is `blocked` with an empty requirement
  set. The engine does not infer that a municipal amendment outranks a state adoption because of how the file is
  ordered.
- **Approval is a gate.** Layers with status `draft` or `expert_review` contribute nothing, however authoritative they
  look.
- **Effective dates are evaluated against the submission date**, at layer and at requirement level, inclusive on both
  ends.
- **Version pinning.** A layer written against a specific ancestor version is not applied when the ancestor has moved
  on, and its descendants are then orphaned too.
- **Cycle detection** on the parent chain.
- **Explicit overrides** carry a recorded reason and win over the provision they descend from; the replaced provision is
  retained in `replaced` rather than discarded.
- **Equal-rank disagreement is a conflict, not a choice.** The requirement resolves to `null`, both candidates are
  listed with their layer, and `evaluateResolvedRequirement` returns `unable_to_determine` with `citable: false`.
- **Permit-specific applicability** excludes requirements for other permit types and records why.
- **Provenance** for every value: layer, kind, version, section number, verbatim text, source URL, effective date, and
  whether it was a definition or an override.
- **A missing measured value abstains** (`unable_to_determine`) instead of passing.

`evaluateResolvedRequirement` is the single bridge to the deterministic evaluator, so an unresolved or conflicted
requirement can never become a finding.

## 5. Added: jurisdiction registry (Milestone 2, §5–§6)

`packages/rules-engine/src/jurisdiction-registry.ts` holds nine Washington municipalities with the brief's status
ladder (`research_started` → … → `independently_validated`). `isOperational()` is false for everything below
`approved_configuration`, and `registryDisclosure()` returns the sentence a screen must show.

Four entries (Seattle, Bellevue, Renton, Spokane) record public sources actually opened on 2026-12-08, each with the
observation, kind, and retrieval date. Five (Redmond, Sammamish, Issaquah, Kirkland, Bothell) are `research_started`
with `lastVerifiedAt: null` and no URL, because nothing was reviewed — the registry does not invent a website or a
code edition to look complete.

No entry has an approved code configuration, no adopted code edition was confirmed, and no partnership exists. The
`publicSources` observations are what the public pages state, not verified integrations.

## 6. Added: jurisdiction screen

`/staff/jurisdictions` (Administration → Jurisdictions, `regulation.manage`) renders the registry with each recorded
limitation, the disclosure statement, and — for the fictional illustrative package — every resolved requirement with its
governing layer, citation, replaced provisions, excluded layers and the approved precedence policy. The package is
labelled illustrative on the result object and in the page copy.

## 7. What this does not establish

- The inheritance engine has no jurisdiction package derived from a real code. The only package is fictional fixture
  data (`inheritance-fixtures.ts`, `regulatoryStatus: "illustrative"`).
- No rule in the demo database is generated from a resolved requirement yet; the rules engine still reads
  `compliance_rules`. The bridge function exists and is tested, but the pipeline is not wired to it.
- Coverage analytics (§9) still exists only as the per-permit `reviewCoverage()` helper; there is no
  jurisdiction-by-permit-category coverage dashboard, and no denominator has been defined for a percentage.
- No regulatory source monitoring, change detection, or approval workflow (§8) was added; `knowledge_sources` stores a
  checksum but nothing schedules or compares versions.
- Nothing is deployed, so nothing is staging-verified.

## 8. Next work, in dependency order

1. Persist jurisdiction packages (schema + Zod schemas) and replace the fixture with an administrator-editable
   package, keeping the illustrative label until an authorised approval exists.
2. Wire `evaluateResolvedRequirement` into the review pipeline behind an explicit per-tenant switch, with a
   full-vs-resolved equivalence test before it can affect a finding.
3. Coverage analytics with a defined, displayed denominator per jurisdiction and permit category.
4. Source monitoring: candidate version, retained previous version, changed sections, affected rules, review task,
   human approval.
