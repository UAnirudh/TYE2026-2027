import { describe, expect, it } from "vitest";
import {
  INSPECTION_REQUESTABLE_STATUSES,
  PERMIT_STATUSES,
  STATUS_LABELS,
  STATUS_TONE,
  TRANSITIONS,
  availableTransitionsForRole,
  findTransition,
  transitionsFrom,
} from "./status";
import { ROLE_PERMISSIONS, roleHasPermission } from "./roles";

describe("permit lifecycle", () => {
  it("labels and tones every declared status", () => {
    for (const status of PERMIT_STATUSES) {
      expect(STATUS_LABELS[status]).toBeTruthy();
      expect(STATUS_TONE[status]).toBeTruthy();
    }
  });

  it("never targets an undefined status", () => {
    const known = new Set(PERMIT_STATUSES);
    for (const transition of TRANSITIONS) {
      expect(known.has(transition.to)).toBe(true);
      for (const from of transition.from) expect(known.has(from)).toBe(true);
    }
  });

  it("records a documented reason for denial decisions", () => {
    const denial = TRANSITIONS.find((transition) => transition.trigger === "official.deny");
    expect(denial).toBeDefined();
    expect(denial!.requiresReason).toBe(true);
    expect(TRANSITIONS.filter((transition) => transition.legalDecision).length).toBeGreaterThanOrEqual(3);
  });

  it("restricts approval, denial and issuance to human municipal roles", () => {
    for (const trigger of ["official.approve", "official.deny", "official.issue"] as const) {
      const definition = TRANSITIONS.find((transition) => transition.trigger === trigger);
      expect(definition).toBeDefined();
      expect(definition!.roles).not.toContain("applicant");
      expect(definition!.roles).not.toContain("platform_operator");
      expect(definition!.roles).not.toContain("auditor");
      expect(definition!.roles.every((role) => role === "municipality_admin" || role === "department_manager")).toBe(true);
    }
  });

  it("does not let an applicant approve or issue their own permit", () => {
    expect(roleHasPermission("applicant", "permit.issue")).toBe(false);
    expect(roleHasPermission("applicant", "permit.deny")).toBe(false);
    expect(roleHasPermission("applicant", "finding.disposition")).toBe(false);
    expect(roleHasPermission("applicant", "review.run")).toBe(false);
    const applicantTransitions = availableTransitionsForRole("DRAFT", "applicant").map((transition) => transition.trigger);
    expect(applicantTransitions).toContain("applicant.submit");
    expect(applicantTransitions).not.toContain("official.approve");
    expect(applicantTransitions).not.toContain("official.issue");
  });

  it("keeps audit access read-only", () => {
    expect(roleHasPermission("auditor", "audit.read")).toBe(true);
    expect(roleHasPermission("auditor", "permit.transition")).toBe(false);
    expect(roleHasPermission("auditor", "finding.disposition")).toBe(false);
  });

  it("allows inspection requests only after issuance", () => {
    expect(INSPECTION_REQUESTABLE_STATUSES).toEqual(["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS"]);
    expect(INSPECTION_REQUESTABLE_STATUSES).not.toContain("APPROVED");
    expect(INSPECTION_REQUESTABLE_STATUSES).not.toContain("DRAFT");
    for (const status of INSPECTION_REQUESTABLE_STATUSES) {
      expect(PERMIT_STATUSES).toContain(status);
    }
  });

  it("lets an applicant withdraw while the application is under review", () => {
    // Regression: the state machine allowed withdrawal before acceptance and
    // after corrections, but not during departmental or final review.
    for (const status of ["SUBMITTED", "INTAKE_REVIEW", "ACCEPTED", "DEPARTMENT_REVIEW", "RESUBMITTED", "FINAL_REVIEW"] as const) {
      const transition = findTransition(status, "applicant.withdraw");
      expect(transition?.to).toBe("WITHDRAWN");
      expect(transition?.roles).toContain("applicant");
    }
    expect(findTransition("ISSUED", "applicant.withdraw")).toBeUndefined();
    expect(findTransition("APPROVED", "applicant.withdraw")).toBeUndefined();
  });

  it("finds a transition only from a valid source status", () => {
    expect(findTransition("DRAFT", "applicant.submit")?.to).toBe("SUBMITTED");
    expect(findTransition("ISSUED", "applicant.submit")).toBeUndefined();
    expect(transitionsFrom("COMPLETED")).toHaveLength(0);
  });

  it("gives every role a non-empty permission set", () => {
    for (const permissions of Object.values(ROLE_PERMISSIONS)) expect(permissions.length).toBeGreaterThan(0);
  });
});
