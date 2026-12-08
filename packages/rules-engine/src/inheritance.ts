/**
 * Regulatory inheritance.
 *
 * Federalism means the requirement that actually governs a permit is assembled
 * from several layers: a model code, the state's adopted edition, municipal
 * amendments, departmental requirements, and permit-specific applicability.
 * This module resolves those layers into one inspectable effective set.
 *
 * Deliberate constraints, because this decides what a municipality tells a
 * resident:
 *  - Precedence is never inferred from the layer order in the file. A
 *    jurisdiction must supply an approved precedence policy, and without one
 *    the resolver refuses to produce an effective set.
 *  - Only layers in `approved` status contribute. A draft amendment that looks
 *    authoritative still changes nothing.
 *  - Effective dates are evaluated against the permit's submission date, not
 *    today.
 *  - Two approved sources at the same precedence that disagree produce a
 *    recorded conflict and no value. The resolver never picks one silently.
 *  - Every value carries its provenance (layer, version, section, source URL),
 *    so a reviewer can see why a requirement is what it is.
 *
 * NOTHING here interprets law. It assembles what an authorised administrator
 * has already approved.
 */

import type { AssessmentOutcome } from "@civiclayer/contracts";

export type RegulatoryLayerKind =
  | "model_code"
  | "state_adoption"
  | "municipal_amendment"
  | "department_requirement"
  | "permit_applicability";

export type RegulatoryValue = string | number | boolean;

export interface RegulatoryCitation {
  /** Section number as the publishing body writes it. */
  sectionNo: string;
  /** Verbatim text of the cited provision. Empty is a defect, not a warning. */
  text: string;
  /** Public URL of the source, when the municipality has one on file. */
  sourceUrl: string | null;
}

export interface RequirementDefinition {
  /** Stable across layers: the same key is the same requirement. */
  key: string;
  label: string;
  value: RegulatoryValue;
  unit?: string;
  citation: RegulatoryCitation;
  /** Requirement-level window, narrower than the layer's window. */
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  /** Only applies to these permit type codes. Absent means all. */
  permitTypeCodes?: string[];
  /** Only applies in these zoning districts. Absent means all. */
  zoning?: string[];
}

export interface RequirementOverride {
  /** Requirement defined by an ancestor layer. */
  requirementKey: string;
  value: RegulatoryValue;
  unit?: string;
  citation: RegulatoryCitation;
  /** Why this jurisdiction departs from the parent provision. */
  reason: string;
}

export interface RegulatoryLayer {
  id: string;
  kind: RegulatoryLayerKind;
  label: string;
  /** Version of the source document, e.g. "2021 IRC" or "Ord. 2024-11". */
  version: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** The layer this one derives from, or null for a root. */
  parentId: string | null;
  status: "research" | "draft" | "expert_review" | "approved";
  approvedBy: string | null;
  approvedAt: string | null;
  sourceUrl: string | null;
  requirements: RequirementDefinition[];
  overrides?: RequirementOverride[];
  /**
   * Pin the ancestor version this layer was written against. A layer whose
   * parent has since changed version is not applied.
   */
  requiresVersion?: { layerId: string; version: string }[];
}

export interface PrecedencePolicy {
  /**
   * Layer kinds from least to most authoritative, as the jurisdiction approved
   * them. Position is the rank: a higher index wins.
   */
  order: RegulatoryLayerKind[];
  /** What to do when two equal-rank layers disagree. Currently: stop. */
  conflictPolicy: "block";
  approvedBy: string;
  approvedAt: string;
}

export interface JurisdictionRegulatoryPackage {
  jurisdictionId: string;
  name: string;
  state: string;
  layers: RegulatoryLayer[];
  /** Absent means no approved precedence has been recorded for this jurisdiction. */
  precedence: PrecedencePolicy | null;
  /** Explicitly labelled illustrative packages must not be shown as law. */
  regulatoryStatus: "illustrative" | "draft" | "approved";
}

export interface ResolutionContext {
  permitTypeCode: string;
  /** ISO date or timestamp of the application submission. */
  date: string;
  zoning?: string | null;
}

export interface RequirementProvenance {
  layerId: string;
  layerKind: RegulatoryLayerKind;
  layerLabel: string;
  version: string;
  sectionNo: string;
  text: string;
  sourceUrl: string | null;
  effectiveFrom: string;
  /** "definition" or "override". */
  contribution: "definition" | "override";
  reason?: string;
}

export type ResolvedStatus = "resolved" | "conflict" | "unresolved";

export interface RegulatoryConflict {
  requirementKey: string;
  label: string;
  /** Every competing value with the layer that supplied it. */
  candidates: { layerId: string; layerKind: RegulatoryLayerKind; version: string; value: RegulatoryValue }[];
  resolution: "unresolved_conflict";
  /** What a person must do. */
  action: string;
}

export interface Diagnostic {
  layerId: string | null;
  code:
    | "no_precedence_policy"
    | "layer_not_approved"
    | "layer_not_effective"
    | "parent_missing"
    | "version_mismatch"
    | "cycle_detected"
    | "requirement_not_applicable"
    | "override_target_missing"
    | "override_target_inactive";
  message: string;
}

export interface ResolvedRequirement {
  key: string;
  label: string;
  value: RegulatoryValue | null;
  unit?: string;
  status: ResolvedStatus;
  provenance: RequirementProvenance[];
  conflicts: RegulatoryConflict[];
  /** Definitions from lower-precedence layers that this value replaced. */
  replaced: RequirementProvenance[];
}

export interface ResolutionResult {
  jurisdictionId: string;
  regulatoryStatus: JurisdictionRegulatoryPackage["regulatoryStatus"];
  /** True when no effective set could be produced at all. */
  blocked: boolean;
  blockedReason: string | null;
  policy: PrecedencePolicy | null;
  requirements: ResolvedRequirement[];
  conflicts: RegulatoryConflict[];
  diagnostics: Diagnostic[];
  appliedLayers: string[];
  ignoredLayers: { layerId: string; reason: string }[];
  /** Reviewable summary of which layers contributed and which did not. */
  contribution: { layerId: string; label: string; kind: RegulatoryLayerKind; version: string; contributed: number }[];
}

const DEFAULT_ORDER: RegulatoryLayerKind[] = [
  "model_code",
  "state_adoption",
  "municipal_amendment",
  "department_requirement",
  "permit_applicability",
];

function day(value: string): string {
  return value.slice(0, 10);
}

function withinWindow(from: string | null | undefined, to: string | null | undefined, date: string): boolean {
  const target = day(date);
  if (from && day(from) > target) return false;
  if (to && day(to) < target) return false;
  return true;
}

function sameValue(a: RegulatoryValue, b: RegulatoryValue): boolean {
  if (typeof a === "number" || typeof b === "number") {
    const left = typeof a === "number" ? a : Number(a);
    const right = typeof b === "number" ? b : Number(b);
    if (Number.isFinite(left) && Number.isFinite(right)) return Math.abs(left - right) < 1e-9;
  }
  if (typeof a === "boolean" || typeof b === "boolean") return a === b;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function appliesToContext(requirement: RequirementDefinition, context: ResolutionContext): boolean {
  if (requirement.permitTypeCodes && requirement.permitTypeCodes.length > 0) {
    if (!requirement.permitTypeCodes.includes(context.permitTypeCode)) return false;
  }
  if (requirement.zoning && requirement.zoning.length > 0) {
    const zoning = (context.zoning ?? "").trim().toUpperCase();
    if (!requirement.zoning.some((entry) => entry.trim().toUpperCase() === zoning)) return false;
  }
  return true;
}

/** Follow the parent chain from a layer up to its root, detecting cycles. */
function ancestors(
  layer: RegulatoryLayer,
  byId: Map<string, RegulatoryLayer>,
): { chain: RegulatoryLayer[]; cyclic: boolean } {
  const chain: RegulatoryLayer[] = [];
  const seen = new Set<string>([layer.id]);
  let cursor = layer.parentId ? byId.get(layer.parentId) : undefined;
  while (cursor) {
    if (seen.has(cursor.id)) return { chain, cyclic: true };
    seen.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return { chain, cyclic: false };
}

/**
 * Resolve a jurisdiction package into the requirement set that governs one
 * permit on one date.
 *
 * Pure and synchronous: no database, no model call, no clock.
 */
export function resolveRegulatoryRequirements(
  pkg: JurisdictionRegulatoryPackage,
  context: ResolutionContext,
): ResolutionResult {
  const diagnostics: Diagnostic[] = [];
  const ignoredLayers: { layerId: string; reason: string }[] = [];

  if (!pkg.precedence) {
    return {
      jurisdictionId: pkg.jurisdictionId,
      regulatoryStatus: pkg.regulatoryStatus,
      blocked: true,
      blockedReason:
        "No approved precedence policy is recorded for this jurisdiction. CivicLayer does not infer which source outranks another.",
      policy: null,
      requirements: [],
      conflicts: [],
      diagnostics: [
        {
          layerId: null,
          code: "no_precedence_policy",
          message: "Record an approved precedence policy before this package can resolve requirements.",
        },
      ],
      appliedLayers: [],
      ignoredLayers: pkg.layers.map((layer) => ({ layerId: layer.id, reason: "No approved precedence policy." })),
      contribution: [],
    };
  }

  const byId = new Map(pkg.layers.map((layer) => [layer.id, layer]));
  const rank = new Map<RegulatoryLayerKind, number>();
  for (const [index, kind] of pkg.precedence.order.entries()) rank.set(kind, index);
  for (const kind of DEFAULT_ORDER) if (!rank.has(kind)) rank.set(kind, rank.size);

  const applied: RegulatoryLayer[] = [];

  for (const layer of pkg.layers) {
    if (layer.status !== "approved") {
      ignoredLayers.push({ layerId: layer.id, reason: `Layer status is "${layer.status}", not approved.` });
      diagnostics.push({
        layerId: layer.id,
        code: "layer_not_approved",
        message: `${layer.label} is not approved and cannot contribute requirements.`,
      });
      continue;
    }
    if (!withinWindow(layer.effectiveFrom, layer.effectiveTo, context.date)) {
      ignoredLayers.push({ layerId: layer.id, reason: "Layer is not in force on the submission date." });
      diagnostics.push({
        layerId: layer.id,
        code: "layer_not_effective",
        message: `${layer.label} is not in force on ${day(context.date)}.`,
      });
      continue;
    }
    if (layer.parentId && !byId.has(layer.parentId)) {
      ignoredLayers.push({ layerId: layer.id, reason: `Parent layer ${layer.parentId} is missing.` });
      diagnostics.push({
        layerId: layer.id,
        code: "parent_missing",
        message: `${layer.label} derives from ${layer.parentId}, which is not in this package.`,
      });
      continue;
    }
    if (layer.parentId && ancestors(layer, byId).cyclic) {
      ignoredLayers.push({ layerId: layer.id, reason: "Parent chain is cyclic." });
      diagnostics.push({
        layerId: layer.id,
        code: "cycle_detected",
        message: `${layer.label} has a cyclic parent chain.`,
      });
      continue;
    }
    const pinnedMismatch = (layer.requiresVersion ?? []).find((pin) => {
      const target = byId.get(pin.layerId);
      return !target || target.version !== pin.version;
    });
    if (pinnedMismatch) {
      const target = byId.get(pinnedMismatch.layerId);
      ignoredLayers.push({
        layerId: layer.id,
        reason: `Requires ${pinnedMismatch.layerId} version ${pinnedMismatch.version}, found ${target?.version ?? "none"}.`,
      });
      diagnostics.push({
        layerId: layer.id,
        code: "version_mismatch",
        message: `${layer.label} was written against ${pinnedMismatch.version} and is not applied to ${
          target?.version ?? "a missing layer"
        }.`,
      });
      continue;
    }
    applied.push(layer);
  }

  // A layer only stands on an ancestor that is itself in force and approved. A
  // municipal amendment to a superseded state adoption changes nothing.
  const activeIds = new Set(applied.map((layer) => layer.id));
  const orphaned: RegulatoryLayer[] = [];
  for (const layer of applied) {
    const inactive = ancestors(layer, byId).chain.find((ancestor) => !activeIds.has(ancestor.id));
    if (!inactive) continue;
    orphaned.push(layer);
    ignoredLayers.push({ layerId: layer.id, reason: `Ancestor ${inactive.id} is not in force or not approved.` });
    diagnostics.push({
      layerId: layer.id,
      code: "parent_missing",
      message: `${layer.label} derives from ${inactive.label}, which is not part of the effective set.`,
    });
  }
  const active = applied.filter((layer) => !orphaned.includes(layer));

  const layerRank = (layer: RegulatoryLayer): number => rank.get(layer.kind) ?? 0;

  interface Candidate {
    layer: RegulatoryLayer;
    requirement: RequirementDefinition;
    contribution: "definition" | "override";
    reason?: string;
  }

  const candidates = new Map<string, Candidate[]>();

  const pushCandidate = (key: string, candidate: Candidate): void => {
    const list = candidates.get(key) ?? [];
    list.push(candidate);
    candidates.set(key, list);
  };

  for (const layer of active) {
    for (const requirement of layer.requirements) {
      if (!withinWindow(requirement.effectiveFrom, requirement.effectiveTo, context.date)) {
        diagnostics.push({
          layerId: layer.id,
          code: "layer_not_effective",
          message: `${requirement.label} in ${layer.label} is outside its effective window on ${day(context.date)}.`,
        });
        continue;
      }
      if (!appliesToContext(requirement, context)) {
        diagnostics.push({
          layerId: layer.id,
          code: "requirement_not_applicable",
          message: `${requirement.label} in ${layer.label} does not apply to this permit type or zoning district.`,
        });
        continue;
      }
      pushCandidate(requirement.key, { layer, requirement, contribution: "definition" });
    }

    for (const override of layer.overrides ?? []) {
      // An override is only meaningful if the layer it amends is actually in
      // force; otherwise the administrator is looking at a stale edit.
      const chain = ancestors(layer, byId).chain.map((entry) => entry.id);
      const targets = (candidates.get(override.requirementKey) ?? []).filter((candidate) =>
        chain.includes(candidate.layer.id),
      );
      if (targets.length === 0) {
        diagnostics.push({
          layerId: layer.id,
          code: "override_target_missing",
          message: `${layer.label} overrides ${override.requirementKey}, but no active ancestor defines it.`,
        });
        continue;
      }
      const target = targets.reduce((best, candidate) =>
        layerRank(candidate.layer) > layerRank(best.layer) ? candidate : best,
      );
      pushCandidate(override.requirementKey, {
        layer,
        requirement: {
          key: override.requirementKey,
          label: target.requirement.label,
          value: override.value,
          unit: override.unit ?? target.requirement.unit,
          citation: override.citation,
        },
        contribution: "override",
        reason: override.reason,
      });
    }
  }

  // Any layer that only defines requirements is still "applied"; an override
  // whose target is gone is reported above.
  const requirements: ResolvedRequirement[] = [];
  const conflicts: RegulatoryConflict[] = [];

  for (const [key, list] of [...candidates.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const provenance = (candidate: Candidate): RequirementProvenance => ({
      layerId: candidate.layer.id,
      layerKind: candidate.layer.kind,
      layerLabel: candidate.layer.label,
      version: candidate.layer.version,
      sectionNo: candidate.requirement.citation.sectionNo,
      text: candidate.requirement.citation.text,
      sourceUrl: candidate.requirement.citation.sourceUrl ?? candidate.layer.sourceUrl,
      effectiveFrom: candidate.layer.effectiveFrom,
      contribution: candidate.contribution,
      reason: candidate.reason,
    });

    // Explicit overrides beat definitions they descend from, regardless of
    // rank: that is what "local amendment" means, and it was approved as part
    // of the layer's own approval.
    const overrides = list.filter((candidate) => candidate.contribution === "override");
    const pool = overrides.length > 0 ? overrides : list;
    const topRank = Math.max(...pool.map((candidate) => layerRank(candidate.layer)));
    const winners = pool.filter((candidate) => layerRank(candidate.layer) === topRank);

    const distinct: RegulatoryValue[] = [];
    for (const winner of winners) {
      if (!distinct.some((value) => sameValue(value, winner.requirement.value))) {
        distinct.push(winner.requirement.value);
      }
    }

    const replaced = list
      .filter((candidate) => !winners.includes(candidate))
      .map(provenance);

    if (distinct.length > 1) {
      const conflict: RegulatoryConflict = {
        requirementKey: key,
        label: winners[0]?.requirement.label ?? key,
        candidates: winners.map((winner) => ({
          layerId: winner.layer.id,
          layerKind: winner.layer.kind,
          version: winner.layer.version,
          value: winner.requirement.value,
        })),
        resolution: "unresolved_conflict",
        action: "An authorised administrator must record which provision governs, or add an approved local amendment.",
      };
      conflicts.push(conflict);
      requirements.push({
        key,
        label: conflict.label,
        value: null,
        unit: winners[0]?.requirement.unit,
        status: "conflict",
        provenance: winners.map(provenance),
        conflicts: [conflict],
        replaced,
      });
      continue;
    }

    const value = distinct[0] ?? null;
    requirements.push({
      key,
      label: winners[0]?.requirement.label ?? key,
      value,
      unit: winners[0]?.requirement.unit,
      status: value === null ? "unresolved" : "resolved",
      provenance: winners.map(provenance),
      conflicts: [],
      replaced,
    });
  }

  const contribution = active.map((layer) => ({
    layerId: layer.id,
    label: layer.label,
    kind: layer.kind,
    version: layer.version,
    contributed: requirements.filter((requirement) =>
      requirement.provenance.some((entry) => entry.layerId === layer.id),
    ).length,
  }));

  return {
    jurisdictionId: pkg.jurisdictionId,
    regulatoryStatus: pkg.regulatoryStatus,
    blocked: false,
    blockedReason: null,
    policy: pkg.precedence,
    requirements,
    conflicts,
    diagnostics,
    appliedLayers: active.map((layer) => layer.id),
    ignoredLayers,
    contribution,
  };
}

/**
 * Translate a resolved requirement into a rule evaluation.
 *
 * This is the bridge to the deterministic rules engine: a resolved value plus a
 * measured fact produces an outcome, and an unresolved or conflicted
 * requirement can never produce one. A missing value is an abstention, not a
 * pass.
 */
export function evaluateResolvedRequirement(
  requirement: ResolvedRequirement,
  actual: RegulatoryValue | null | undefined,
): { outcome: AssessmentOutcome; reason: string; citable: boolean } {
  const citable = requirement.status === "resolved" && requirement.provenance.length > 0;
  if (requirement.status === "conflict") {
    return {
      outcome: "unable_to_determine",
      reason: "Two approved sources disagree about this requirement; a reviewer must resolve the conflict.",
      citable: false,
    };
  }
  if (requirement.status === "unresolved" || requirement.value === null) {
    return {
      outcome: "unable_to_determine",
      reason: "No approved value is recorded for this requirement.",
      citable: false,
    };
  }
  if (actual === null || actual === undefined || actual === "") {
    return {
      outcome: "unable_to_determine",
      reason: "The application does not state the value this requirement measures.",
      citable,
    };
  }

  const expected = requirement.value;
  const numeric = typeof expected === "number" || typeof actual === "number";
  if (numeric) {
    const left = typeof actual === "number" ? actual : Number(actual);
    const right = typeof expected === "number" ? expected : Number(expected);
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      return { outcome: "unable_to_determine", reason: "The values are not comparable numbers.", citable };
    }
    const unit = requirement.unit ? ` ${requirement.unit}` : "";
    return left === right
      ? { outcome: "satisfied", reason: `Matches the required ${right}${unit}.`, citable }
      : {
          outcome: "potential_noncompliance",
          reason: `Stated ${left}${unit}; the approved requirement is ${right}${unit}.`,
          citable,
        };
  }
  return sameValue(expected, actual)
    ? { outcome: "satisfied", reason: "Matches the approved requirement.", citable }
    : { outcome: "potential_noncompliance", reason: "Differs from the approved requirement.", citable };
}
