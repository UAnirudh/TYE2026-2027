# Phase 4 — Decisions

Format matches [`../DECISIONS.md`](../DECISIONS.md): context → decision → consequences → status. These are Phase 4
decisions made while auditing and implementing the intelligence layer.

---

## ADR-P4-1 — Evidence verification is one shared service, not inline logic

**Context.** The review pipeline already checked citations, pages, and unsupported numbers, but the logic lived inside a
900-line function. Any other caller (pre-check, assistant, future shadow mode) would have copied it.

**Decision.** `packages/document-intelligence/src/evidence-verification.ts` owns the classification. It is a pure
function over a claim, a page snapshot, a regulation snapshot, and the application date. The pipeline calls it and
renders its limitations as reviewer notes.

**Consequences.** One tested definition of "verified". The service can be reused by shadow mode and by the applicant
pre-check. Adding a check means changing one file and its tests. The pipeline still decides what to persist; the service
never writes.

**Status.** Accepted and implemented.

---

## ADR-P4-2 — Applicability uses three-valued logic and never treats unknown as a pass

**Context.** `evaluateRule` reduces applicability to a boolean `appliesWhen`. That cannot distinguish "the project is in
a residential zone" from "we do not know the zone", and it cannot express "a person must interpret this".

**Decision.** A separate engine returns one of five decisions, with per-condition met/unmet/unknown states, missing
facts, and an explanation. A condition can be marked interpretive; when it is met, the decision is
`requires_human_interpretation`. `allowsDeterministicFinding()` gates whether a rule may produce a conclusion.

**Consequences.** Missing facts are visible rather than silently collapsing to "not applicable". The engine is tested but
not yet wired into `evaluateRule`, because that changes stored outcomes and needs a migration plan for existing findings.

**Status.** Accepted; engine implemented, wiring pending.

---

## ADR-P4-3 — Do not rewrite the database without a target to test against

**Context.** Phase 4 asks for hosted infrastructure and names Postgres. The current build is `node:sqlite`, and a port is
a multi-day change touching every query.

**Decision.** Keep SQLite until a hosting account exists and a staging Postgres is reachable. Prepare the migration plan
and the schema notes, but do not perform a blind rewrite that cannot be run.

**Consequences.** The hosted milestone stays blocked, honestly. The alternative — a half-ported data layer with no
database to test it — would be worse than no port.

**Status.** Accepted; revisit when B1 clears.

---

## ADR-P4-4 — No silent model fallback when a capability is required

**Context.** `getAiProvider()` falls back to the local deterministic provider when an external provider is misconfigured,
so the review pipeline keeps working offline. That is correct for a default, and dangerous for a task that requires
vision or structured output.

**Decision.** Fallback is acceptable only for tasks whose route declares it. A task that requires a capability the
available provider lacks must fail with an explicit "model unavailable" status rather than producing a lower-quality
result that looks the same. This is a policy decision; the gateway that enforces it is not built yet.

**Consequences.** Some reviews will show "AI unavailable" instead of a partial result. That is the intended behaviour:
an accurate unavailable status is better than an unlabelled downgrade.

**Status.** Accepted; enforcement pending the model gateway.

---

## ADR-P4-5 — Keep the branch-based Pages deployment until Actions billing is fixed

**Context.** GitHub Actions cannot start on this account, so the workflow-only Pages deployment never ran.

**Decision.** Publish `site/` from the `gh-pages` branch with `.nojekyll`, verify the published bytes, and keep the
workflow for the switch back. Document that publishing is now an explicit command.

**Consequences.** The showcase is live and free, but `main` and `gh-pages` can drift. Every site change needs
`git subtree push --prefix=site origin gh-pages`. The previous decision to publish through Actions remains the target.

**Status.** Accepted.

---

## ADR-P4-6 — Cached reviews are keyed on a pipeline version

**Context.** Review runs are reused when documents, rules, provider, and model are unchanged. The evidence rules changed
in this pass, and a verification run still returned the old cached findings.

**Decision.** `REVIEW_PIPELINE_VERSION` is part of the idempotency hash. Bump it whenever review behaviour changes.

**Consequences.** A code change forces one recomputation per permit instead of reusing stale findings. The cost is a few
seconds per permit; the alternative is serving conclusions produced by rules that no longer exist.

**Status.** Accepted and implemented.
