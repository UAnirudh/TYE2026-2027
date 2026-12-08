# Phase 6 — roadmap

## Sequencing principle

Verification before expansion. A capability that cannot be exercised end to end is not a capability,
and adding modules on top of unverified infrastructure multiplies unverified surface area. Phase 6
therefore spends its first milestone making the existing system measurable, and only then adds depth.

## Milestone 1 — Verification (this pass)

Done: production build, end-to-end suite, unit suite, benchmark, seeded data-path check, harness
repair, capability inventory, backlog.

Remaining inside Milestone 1: `eslint` has no gate; there is no accessibility or security assessment;
`review.ts` has no unit test (backlog CL6-003).

## Milestone 2 — Intelligence foundations

Order matters, because each step depends on the previous one:

1. **Evidence dependency graph (CL6-006).** A stored edge table, not a graph database. The measured
   requirement is reverse lookup ("what depends on this measurement?"), which a relational table
   answers.
2. **Incremental re-review (CL6-007).** Only after the graph exists, and only with an equivalence test
   against full processing. Any mismatch falls back to full processing.
3. **Document intermediate representation.** A typed structure for sheets, regions, text, explicit
   dimensions, and facts with source coordinates. It must not claim inferred geometry.
4. **Review plan in the UI (CL6-005).** Makes "what will be checked" visible before a run.

## Milestone 3 — Research

Synthetic drawing generator (CL6-011) before any geometric reasoning, because geometry without ground
truth is unmeasurable. Calibration study (CL6-012) only where a probabilistic output exists. No
capability is promoted from research into the product without a benchmark case.

## Milestone 4 — Reliable AI execution

Blocked on a provider decision. The tool registry and action-proposal system can be built against the
local provider, but their value is unproven until a model is configured. Sequence: tool registry with
declared schemas, then proposals with human approval, then evaluation gates, then adversarial cases.

## Milestone 5 — Enterprise operations

Onboarding, integration reliability, and collaborative review. These should follow the intelligence
work because they depend on stable configuration models.

## Milestones 6–8 — Product, infrastructure, customer readiness

Not scheduled. They require either a hosted environment or a real municipal partner, neither of which
exists.

## Proposed Phase 7

Phase 7 is authorised municipal pilots and real-world validation. Everything in this repository is
synthetic; no amount of additional code substitutes for one partner's historical data and staff
feedback. The gating items are a hosting target, a data-processing agreement, and an evaluation
protocol with a pre-registered baseline.

## Explicit stopping conditions

Development should stop, rather than invent work, when:

- the only remaining tasks require credentials, hosting, or authorised data;
- a claim can only be advanced by an independent assessor or a municipal partner;
- additional code would not change any measured result.
