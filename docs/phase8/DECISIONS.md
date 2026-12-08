# Phase 8 — decisions

## D8-01: Precedence is configuration, never inference

**Decision.** `resolveRegulatoryRequirements` refuses to produce an effective set when a jurisdiction has no approved
`PrecedencePolicy`. It does not derive precedence from layer order, file order, or the fact that a local amendment
usually wins.

**Why.** Assuming that a municipal amendment outranks a state adoption is a legal conclusion. CivicLayer assembles what
an authorised administrator approved; it does not decide which source governs.

**Consequence.** A jurisdiction package is inert until someone records a policy with an approver and a date. That is the
intended friction. The blocked result names the missing policy rather than failing silently.

## D8-02: An equal-rank disagreement is a conflict with no value

**Decision.** Two approved layers of the same kind supplying different values for one requirement produce
`status: "conflict"`, `value: null`, and an `action` naming what a person must do. The evaluator returns
`unable_to_determine` and `citable: false`.

**Alternatives rejected.** Picking the newer layer, picking the more specific one, or picking the first in file order.
Each of those is a precedence rule that no one approved.

**Consequence.** A conflict is visible on the jurisdictions screen and blocks a finding instead of producing one from an
arbitrary choice.

## D8-03: Only `approved` layers contribute, and an orphaned layer is not applied

**Decision.** Layer status `research`, `draft`, and `expert_review` are excluded with a diagnostic. A layer whose
ancestor is not part of the effective set is also excluded, even when the layer itself is approved and in force.

**Why.** An amendment to a superseded provision is not law, and an amendment to a draft is not law either. Applying
either would attribute a requirement to a source that does not currently govern.

## D8-04: Requirement-level effective windows are supported

**Decision.** `RequirementDefinition.effectiveFrom/effectiveTo` narrow a layer's window for one requirement.

**Why.** Ordinances frequently phase in one provision. Modelling the window only at the layer forces an administrator
to split a document into artificial layers and lose the citation structure.

## D8-05: The registry records absence explicitly

**Decision.** A jurisdiction with no reviewed source has `publicSources: []`, `lastVerifiedAt: null`, and
`configurationStatus: "research_started"`. `officialWebsite` is null rather than guessed.

**Why.** A registry that fills every field looks complete and is therefore misleading. `registryDisclosure()` returns a
sentence stating that no jurisdiction has an approved configuration, and the screen renders it.

**Consequence.** Nine entries, zero operational. That is the honest state, and it is enforced by a test.

## D8-06: Retrieval dates are per source, not per record

**Decision.** Every `PublicSource` carries its own `retrievedAt`, and `lastVerifiedAt` is only set when at least one
source was opened.

**Why.** Re-using one "last verified" date across sources that were read on different days turns research notes into
claims. The per-source date survives editing a record.

## D8-07: The illustrative package ships in the package, labelled

**Decision.** `ILLUSTRATIVE_PACKAGE` lives in `packages/rules-engine/src/inheritance-fixtures.ts`, is exported from the
package root, and carries `regulatoryStatus: "illustrative"`, which the resolver copies onto the result.

**Why.** The screen needs something to render, and a real code cannot be ingested. Putting the label on the data means
a future screen cannot render it as approved without deliberately discarding the field.

## D8-08: The resolver is not yet in the review path

**Decision.** `evaluateResolvedRequirement` exists and is tested, but the review pipeline still reads
`compliance_rules`. No finding in the demo database is produced from an inherited requirement.

**Why.** Introducing a second requirement source into the pipeline without an equivalence test would change findings
silently. The switch belongs behind an explicit per-tenant flag and a full-versus-resolved comparison.

**Consequence.** Milestone 2's engine is real and testable, but it does not yet affect what a reviewer sees. This is
recorded as partial in the registry rather than as a shipped capability.
