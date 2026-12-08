import { describe, expect, it } from "vitest";
import {
  evaluateResolvedRequirement,
  resolveRegulatoryRequirements,
  type JurisdictionRegulatoryPackage,
  type RegulatoryLayer,
} from "./inheritance";
import { ILLUSTRATIVE_PACKAGE } from "./inheritance-fixtures";
import {
  WASHINGTON_JURISDICTIONS,
  isOperational,
  listJurisdictions,
  registryDisclosure,
} from "./jurisdiction-registry";

const context = { permitTypeCode: "RES-ALT", date: "2026-11-14T10:00:00.000Z", zoning: "R-1" };

function copy(): JurisdictionRegulatoryPackage {
  return structuredClone(ILLUSTRATIVE_PACKAGE);
}

function find(pkg: JurisdictionRegulatoryPackage, id: string): RegulatoryLayer {
  const found = pkg.layers.find((layer) => layer.id === id);
  if (!found) throw new Error(`missing layer ${id}`);
  return found;
}

function duplicateHeightAmendment(id: string, value: number): RegulatoryLayer {
  return {
    id,
    kind: "municipal_amendment",
    label: `Illustrative amendment ${id}`,
    version: "2025-03",
    effectiveFrom: "2025-03-01",
    effectiveTo: null,
    parentId: "layer-state",
    status: "approved",
    approvedBy: "Demo Administrator",
    approvedAt: "2025-03-01",
    sourceUrl: null,
    requirements: [
      {
        key: "max_height_ft",
        label: "Maximum building height",
        value,
        unit: "ft",
        citation: { sectionNo: "16.20.030", text: "Height limit.", sourceUrl: null },
      },
    ],
  };
}

describe("regulatory inheritance", () => {
  it("resolves a municipal amendment over the model code and keeps provenance", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const setback = result.requirements.find((requirement) => requirement.key === "side_setback_ft");

    expect(result.blocked).toBe(false);
    expect(setback?.status).toBe("resolved");
    expect(setback?.value).toBe(7.5);
    expect(setback?.provenance).toHaveLength(1);
    expect(setback?.provenance[0]?.layerId).toBe("layer-muni");
    expect(setback?.provenance[0]?.contribution).toBe("override");
    expect(setback?.provenance[0]?.reason).toMatch(/increased the side setback/i);
    // The replaced model-code provision is kept, not discarded.
    expect(setback?.replaced.map((entry) => entry.layerId)).toContain("layer-model");
  });

  it("inherits the model-code value when no local amendment touches it", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const height = result.requirements.find((requirement) => requirement.key === "max_height_ft");

    expect(height?.value).toBe(30);
    expect(height?.provenance.map((entry) => entry.layerId)).toEqual(["layer-model"]);
    expect(height?.replaced).toHaveLength(0);
  });

  it("refuses to resolve anything without an approved precedence policy", () => {
    const pkg = copy();
    pkg.precedence = null;

    const result = resolveRegulatoryRequirements(pkg, context);

    expect(result.blocked).toBe(true);
    expect(result.requirements).toHaveLength(0);
    expect(result.blockedReason).toMatch(/precedence policy/i);
    expect(result.diagnostics[0]?.code).toBe("no_precedence_policy");
  });

  it("ignores a layer that is not approved", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const setback = result.requirements.find((requirement) => requirement.key === "side_setback_ft");

    expect(result.appliedLayers).not.toContain("layer-draft");
    expect(result.ignoredLayers.map((entry) => entry.layerId)).toContain("layer-draft");
    expect(setback?.value).toBe(7.5);
    expect(result.diagnostics.some((entry) => entry.code === "layer_not_approved")).toBe(true);
  });

  it("applies a layer only on and after its effective date", () => {
    const pkg = copy();
    find(pkg, "layer-muni").effectiveFrom = "2026-06-01";

    const before = resolveRegulatoryRequirements(pkg, { ...context, date: "2026-05-01" });
    const after = resolveRegulatoryRequirements(pkg, { ...context, date: "2026-06-01" });

    // The amendment does not exist yet on 1 May, so the model code governs.
    expect(before.requirements.find((requirement) => requirement.key === "side_setback_ft")?.value).toBe(5);
    expect(before.appliedLayers).not.toContain("layer-muni");
    expect(before.diagnostics.some((entry) => entry.code === "layer_not_effective")).toBe(true);
    // On the effective date itself it does.
    expect(after.requirements.find((requirement) => requirement.key === "side_setback_ft")?.value).toBe(7.5);
  });

  it("stops applying a layer after its end date", () => {
    const pkg = copy();
    find(pkg, "layer-muni").effectiveTo = "2025-12-31";

    const result = resolveRegulatoryRequirements(pkg, context);
    const setback = result.requirements.find((requirement) => requirement.key === "side_setback_ft");

    expect(setback?.value).toBe(5);
    expect(result.appliedLayers).not.toContain("layer-muni");
  });

  it("lets an approved local amendment outrank the model code", () => {
    const pkg = copy();
    pkg.layers.push(duplicateHeightAmendment("layer-local-height", 28));

    const result = resolveRegulatoryRequirements(pkg, context);
    const height = result.requirements.find((requirement) => requirement.key === "max_height_ft");

    expect(height?.status).toBe("resolved");
    expect(height?.value).toBe(28);
    expect(height?.provenance[0]?.layerKind).toBe("municipal_amendment");
    expect(height?.replaced.map((entry) => entry.layerId)).toContain("layer-model");
  });

  it("reports a conflict instead of choosing between two equal-rank sources", () => {
    const pkg = copy();
    pkg.layers.push(duplicateHeightAmendment("layer-amendment-a", 28));
    pkg.layers.push(duplicateHeightAmendment("layer-amendment-b", 26));

    const result = resolveRegulatoryRequirements(pkg, context);
    const height = result.requirements.find((requirement) => requirement.key === "max_height_ft");

    expect(height?.status).toBe("conflict");
    expect(height?.value).toBeNull();
    expect(height?.conflicts[0]?.candidates.map((candidate) => candidate.value).sort()).toEqual([26, 28]);
    expect(result.conflicts).toHaveLength(1);

    // A conflicted requirement can never produce a compliance outcome.
    const evaluation = evaluateResolvedRequirement(height ?? null, 28);
    expect(evaluation.outcome).toBe("unable_to_determine");
    expect(evaluation.citable).toBe(false);
  });

  it("does not apply a layer written against a different ancestor version", () => {
    const pkg = copy();
    find(pkg, "layer-state").requiresVersion = [{ layerId: "layer-model", version: "2018" }];

    const result = resolveRegulatoryRequirements(pkg, context);

    expect(result.appliedLayers).not.toContain("layer-state");
    // Without its ancestor, the amendment is orphaned too.
    expect(result.appliedLayers).not.toContain("layer-muni");
    expect(result.diagnostics.some((entry) => entry.code === "version_mismatch")).toBe(true);
  });

  it("detects a cyclic parent chain", () => {
    const pkg = copy();
    find(pkg, "layer-state").parentId = "layer-muni";

    const result = resolveRegulatoryRequirements(pkg, context);

    expect(result.diagnostics.some((entry) => entry.code === "cycle_detected")).toBe(true);
    expect(result.appliedLayers).not.toContain("layer-state");
  });

  it("honours a requirement-level effective window", () => {
    const pkg = copy();
    const tree = find(pkg, "layer-muni").requirements.find((requirement) => requirement.key === "tree_canopy_plan");
    if (!tree) throw new Error("missing tree requirement");
    tree.effectiveFrom = "2027-01-01";

    const result = resolveRegulatoryRequirements(pkg, context);

    expect(result.requirements.some((requirement) => requirement.key === "tree_canopy_plan")).toBe(false);
  });

  it("excludes permit-specific requirements for other permit types", () => {
    const result = resolveRegulatoryRequirements(copy(), { ...context, permitTypeCode: "COM-TI" });

    expect(result.requirements.some((requirement) => requirement.key === "tree_canopy_plan")).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === "requirement_not_applicable")).toBe(true);
  });

  it("summarises which layers actually contributed", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const model = result.contribution.find((entry) => entry.layerId === "layer-model");

    expect(result.regulatoryStatus).toBe("illustrative");
    expect(model?.contributed).toBeGreaterThan(0);
    expect(result.contribution.some((entry) => entry.layerId === "layer-state" && entry.contributed === 0)).toBe(true);
  });

  it("treats a missing measured value as an abstention, not a pass", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const height = result.requirements.find((requirement) => requirement.key === "max_height_ft");

    const evaluation = evaluateResolvedRequirement(height ?? null, null);
    expect(evaluation.outcome).toBe("unable_to_determine");
  });

  it("produces a potential noncompliance when a stated value differs from the approved limit", () => {
    const result = resolveRegulatoryRequirements(copy(), context);
    const height = result.requirements.find((requirement) => requirement.key === "max_height_ft");

    const evaluation = evaluateResolvedRequirement(height ?? null, 34);
    expect(evaluation.outcome).toBe("potential_noncompliance");
    expect(evaluation.reason).toMatch(/34/);
  });
});

describe("jurisdiction registry", () => {
  it("lists the researched Washington jurisdictions without claiming operational support", () => {
    const disclosure = registryDisclosure(WASHINGTON_JURISDICTIONS);

    expect(WASHINGTON_JURISDICTIONS).toHaveLength(9);
    expect(disclosure.operational).toBe(0);
    expect(disclosure.statement).toMatch(/research only/i);
    expect(WASHINGTON_JURISDICTIONS.every((record) => !isOperational(record.configurationStatus))).toBe(true);
  });

  it("records a retrieval date only where a public source was actually reviewed", () => {
    for (const record of WASHINGTON_JURISDICTIONS) {
      if (record.publicSources.length === 0) {
        expect(record.lastVerifiedAt).toBeNull();
        expect(record.configurationStatus).toBe("research_started");
      } else {
        expect(record.lastVerifiedAt).toBeTruthy();
        expect(record.publicSources.every((source) => /^\d{4}-\d{2}-\d{2}$/.test(source.retrievedAt))).toBe(true);
        expect(record.configurationStatus).toBe("public_sources_identified");
      }
    }
  });

  it("filters by minimum configuration stage and query", () => {
    const sourced = listJurisdictions(WASHINGTON_JURISDICTIONS, { atLeast: "public_sources_identified" });
    const seattle = listJurisdictions(WASHINGTON_JURISDICTIONS, { query: "seat" });

    expect(sourced.map((record) => record.name).sort()).toEqual(["Bellevue", "Renton", "Seattle", "Spokane"]);
    expect(seattle).toHaveLength(1);
    expect(seattle[0]?.publicSources.length).toBeGreaterThan(0);
  });
});
