# Phase 6 — decisions

Extends [`docs/DECISIONS.md`](../DECISIONS.md), [`docs/phase4/DECISIONS.md`](../phase4/DECISIONS.md), and
[`docs/phase5/DECISIONS.md`](../phase5/DECISIONS.md).

## D6-1. Verify the inherited system before extending it

**Decision.** The first Phase 6 work was running the checks Phase 5 skipped, not adding capability.

**Why.** Six phases of generated code is exactly the situation where a passing unit suite hides an
unbuilt feature. That prediction was correct: a component test had never executed.

**Cost.** No new capability in the first pass. That is the intended trade.

## D6-2. A test that is not collected is a failed test

**Decision.** The vitest include pattern covers `{ts,tsx}`; the `@/` alias and the automatic JSX runtime
are configured. Component tests are collected by default.

**Why.** The suite reported green while a file was never parsed. A count is not evidence unless the
collection is verified, so the fix is in configuration, not in a comment.

**Cost.** Component tests need a jsdom environment and are slower than pure unit tests.

## D6-3. Uncertainty is shown as conditions, never as a score

**Decision.** The review panel lists the posture, the unresolved conditions (blocking first), the
abstention reason, and what would resolve it. No percentage appears.

**Why.** The pipeline computes named evidence conditions, not probabilities. Rendering them preserves
the distinction between "checked and fine" and "could not check" that the research says is the
differentiator.

**Cost.** The panel is wordier than a badge, and reviewers must read it.

## D6-4. Parse stored JSON defensively at the view boundary

**Decision.** `parseFindingUncertainty` returns `null` for malformed, empty, or unrecognised records,
and drops individual bad conditions instead of failing the record.

**Why.** The review page is the screen a reviewer uses to make a decision. A legacy row or a partially
written value must degrade to "no recorded assessment", not crash the page.

**Cost.** Silent degradation can hide a data problem; the null state is deliberate and visible as an
absent panel.

## D6-5. Keep the relational database; no graph database yet

**Decision.** The evidence dependency graph will be a table of edges, not a graph store.

**Why.** The measured requirement is reverse lookup over a bounded set of records. A separate graph
database adds an operational dependency and a consistency problem for a query SQLite answers.

**Cost.** Deep multi-hop traversals will need recursive SQL, which has limits.

## D6-6. Do not build modules ahead of shared infrastructure

**Decision.** Business licensing, public records, and code enforcement remain unimplemented.

**Why.** They would each need their own record model, permissions, and workflow wiring until the
shared record framework exists. Building them now would create the duplication the brief warns about.

**Cost.** The product looks narrower than a suite that claims every municipal department.

## D6-7. No claim without an executed check

**Decision.** Capability classifications in the inventory are tied to a named test or command, and
anything without one is marked implemented-but-unverified.

**Why.** The alternative is a status document that drifts from the tree. The inventory is written so a
reader can re-run the evidence.

**Cost.** The inventory is unflattering: most of the intelligence layer is unreachable from the UI.
