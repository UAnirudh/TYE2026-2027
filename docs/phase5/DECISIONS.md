# Phase 5 — decisions

Each entry records the choice, why it was made, and what it costs. These extend
[`../DECISIONS.md`](../DECISIONS.md) and the Phase 4 record.

## D5-1. Applicability is three-valued and is decided before merit

**Decision.** A requirement can be applicable, not applicable, or undecided. `not_applicable` requires
a definitively unmet condition. A missing fact yields `unable_to_determine` with `requiresHumanReview`.

**Why.** The previous behaviour treated an absent fact as a failed condition, which silently removed
every zoning check when zoning was unknown. A review that quietly checks nothing is worse than one that
declines to conclude.

**Cost.** More findings carry "cannot determine", so reviewers see abstentions where they used to see
silence. That is the intended trade.

## D5-2. Reasoning traces describe inputs, not hidden model thoughts

**Decision.** `buildFindingTrace` records the facts, thresholds, applicability result, citation, and
disposition that were actually used. It does not attempt to reconstruct a model's internal reasoning.

**Why.** A trace that claims to show hidden chain-of-thought is either fabricated or unverifiable.
A record of deterministic inputs and outputs can be checked against the stored data.

**Cost.** The trace explains a rule evaluation, not a language model's judgement. Where a model is
involved, the trace records its inputs and the resulting label, not why.

## D5-3. The compiler emits drafts and generated tests, never approved rules

**Decision.** `compileProvision` returns a `DraftRuleCandidate` with `approvalRequired: true`, its source
span, extracted ambiguities, and boundary tests. `evaluatePublishGate` requires an approved decision, a
named reviewer, an attestation, and a matching citation.

**Why.** A rule compiled from statute and published without human review is an unaudited legal
interpretation. The generated tests make the compiler's assumptions visible before approval.

**Cost.** Compilation is not a one-click ingestion path. Someone must review every draft.

## D5-4. No `eval`; a bounded, typed expression language instead

**Decision.** Guards are parsed into a typed AST with explicit limits (4000 characters, 512 tokens,
24 levels of nesting, 64 list items). Unknown facts evaluate to `unknown`, never `false`.

**Why.** `eval` on regulatory text is remote code execution with a legal consequence. A small language
can be reasoned about, fuzzed, and rejected wholesale.

**Cost.** Reviewers cannot express arbitrary logic; new operators need code and tests.

## D5-5. Uncertainty is a set of evidence conditions, not a score

**Decision.** `assessDetermination` returns a posture (`supported`, `needs_human_confirmation`,
`abstained`), named conditions, an abstention reason, and what would resolve it. No percentages or
probability-like scores appear anywhere in the output.

**Why.** A confidence percentage implies a calibrated probability the system does not have. Named
conditions are inspectable and can be acted on.

**Cost.** The UI cannot sort by a single confidence number. It has to show conditions.

## D5-6. The benchmark measures deterministic components and says so

**Decision.** `@civiclayer/evaluation` benchmarks the rule engine, compiler, guard language, and
workflow validator on hand-written fixtures. `scope` and `limitations` are written into every result
file. The regression gate refuses to judge a benchmark below a minimum case count.

**Why.** A benchmark that implies model accuracy it never measured is a marketing artifact. A gate that
passes on an empty suite is worse than no gate.

**Cost.** The numbers are small and unglamorous, and they do not answer "how accurate is it on real
applications".

## D5-7. SQLite is retained

**Decision.** No Postgres port in this phase.

**Why.** There is no hosted target to verify against. An unverified dialect translation would be a
plausible-looking artifact with unknown correctness.

**Cost.** The production database path stays unproven.

## D5-8. `"shall be N"` is compiled as exact equality, and flagged

**Decision.** A provision that states a bare value without a direction is extracted with operator `==`
and an `exact_equality_assumed` ambiguity of severity `review`.

**Why.** Refusing to extract it loses a common formulation; guessing "minimum" would invent a legal
meaning the text does not state. Extracting the literal reading and flagging it keeps the assumption
visible to the reviewer.

**Cost.** Draft rules built from this phrasing may over-flag. The workbench shows the ambiguity so a
person can correct the direction before publishing.

## D5-9. Abstention is preferred to a softened conclusion

**Decision.** A finding whose evidence trail is unusable is recorded as `insufficient_evidence` and
keeps its explanation, rather than being deleted or reworded into a weaker claim.

**Why.** A reviewer needs to know a check could not be concluded. Hiding that is how a gap becomes a
false pass.

**Cost.** The findings list contains items that are explicitly not conclusions, which needs clear UI
copy.
