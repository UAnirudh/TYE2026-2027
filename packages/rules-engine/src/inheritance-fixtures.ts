import type { JurisdictionRegulatoryPackage, RegulatoryLayer, PrecedencePolicy } from "./inheritance";

/**
 * Illustrative Cedarbrook package.
 *
 * Every string here is fictional test data, in the same way the seeded
 * regulations are: it exists to exercise the inheritance resolver, not to state
 * Washington law. `regulatoryStatus: "illustrative"` travels with the result so
 * a screen cannot present it as an approved configuration.
 */

const SOURCE = "https://example.invalid/cedarbrook-municipal-code";

export const ILLUSTRATIVE_PRECEDENCE: PrecedencePolicy = {
  order: [
    "model_code",
    "state_adoption",
    "municipal_amendment",
    "department_requirement",
    "permit_applicability",
  ],
  conflictPolicy: "block",
  approvedBy: "Demo Administrator",
  approvedAt: "2026-01-15",
};

function layer(partial: Partial<RegulatoryLayer> & Pick<RegulatoryLayer, "id" | "kind" | "label" | "version">): RegulatoryLayer {
  return {
    effectiveFrom: "2024-01-01",
    effectiveTo: null,
    parentId: null,
    status: "approved",
    approvedBy: "Demo Administrator",
    approvedAt: "2026-01-15",
    sourceUrl: SOURCE,
    requirements: [],
    ...partial,
  };
}

export const ILLUSTRATIVE_PACKAGE: JurisdictionRegulatoryPackage = {
  jurisdictionId: "cedarbrook",
  name: "Cedarbrook (fictional)",
  state: "WA",
  regulatoryStatus: "illustrative",
  precedence: ILLUSTRATIVE_PRECEDENCE,
  layers: [
    layer({
      id: "layer-model",
      kind: "model_code",
      label: "Illustrative model residential code",
      version: "2021",
      requirements: [
        {
          key: "side_setback_ft",
          label: "Minimum side setback",
          value: 5,
          unit: "ft",
          citation: { sectionNo: "R302.1", text: "Side setback shall be not less than 5 feet.", sourceUrl: SOURCE },
        },
        {
          key: "max_height_ft",
          label: "Maximum building height",
          value: 30,
          unit: "ft",
          citation: { sectionNo: "R301.3", text: "Building height shall not exceed 30 feet.", sourceUrl: SOURCE },
        },
        {
          key: "energy_code",
          label: "Adopted energy code",
          value: "2021 Model Energy Code",
          citation: { sectionNo: "R401.1", text: "Compliance with the adopted energy code is required.", sourceUrl: SOURCE },
        },
      ],
    }),
    layer({
      id: "layer-state",
      kind: "state_adoption",
      label: "Illustrative state adoption",
      version: "2024",
      parentId: "layer-model",
      requiresVersion: [{ layerId: "layer-model", version: "2021" }],
      requirements: [],
    }),
    layer({
      id: "layer-muni",
      kind: "municipal_amendment",
      label: "Illustrative municipal amendment (Ord. 2024-11)",
      version: "2024-11",
      parentId: "layer-state",
      overrides: [
        {
          requirementKey: "side_setback_ft",
          value: 7.5,
          unit: "ft",
          citation: {
            sectionNo: "16.20.020(A)",
            text: "The minimum side setback is 7.5 feet in the R-1 district.",
            sourceUrl: SOURCE,
          },
          reason: "The council increased the side setback in 2024.",
        },
      ],
      requirements: [
        {
          key: "tree_canopy_plan",
          label: "Tree canopy plan required",
          value: true,
          citation: {
            sectionNo: "16.32.040",
            text: "A tree canopy plan is required for additions exceeding 500 square feet.",
            sourceUrl: SOURCE,
          },
          permitTypeCodes: ["RES-ALT", "RES-NEW"],
        },
      ],
    }),
    layer({
      id: "layer-dept",
      kind: "department_requirement",
      label: "Illustrative department filing standard",
      version: "2025-02",
      parentId: "layer-muni",
      requirements: [
        {
          key: "sheet_numbering",
          label: "Every sheet carries a sheet number",
          value: true,
          citation: {
            sectionNo: "AR-4.2",
            text: "Plan sheets shall carry a sheet number in the title block.",
            sourceUrl: SOURCE,
          },
        },
      ],
    }),
    // Not approved: must contribute nothing, however authoritative it looks.
    layer({
      id: "layer-draft",
      kind: "municipal_amendment",
      label: "Draft amendment (not adopted)",
      version: "draft-2026",
      parentId: "layer-muni",
      status: "expert_review",
      requirements: [
        {
          key: "side_setback_ft",
          label: "Minimum side setback",
          value: 9,
          unit: "ft",
          citation: { sectionNo: "draft", text: "Draft only.", sourceUrl: SOURCE },
        },
      ],
    }),
  ],
};
