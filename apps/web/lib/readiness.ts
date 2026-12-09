import "server-only";
import { buildApplicantReadiness, configurationProblemReadiness, type ApplicantReadiness } from "@civiclayer/rules-engine";
import { ApiError } from "./api";
import { evaluateCurrentCompleteness } from "./completeness";
import type { PermitAccess } from "./permits";

/**
 * Build the applicant-facing readiness view for a stored permit.
 *
 * This is the same deterministic completeness evaluation that staff can run.
 * It is not persisted here: an applicant may check repeatedly while editing,
 * and the result is cheap to recompute. Nothing in this module changes a permit
 * status or writes an audit event.
 */
export function evaluateApplicantReadiness(permit: PermitAccess): ApplicantReadiness {
  try {
    return buildApplicantReadiness(evaluateCurrentCompleteness(permit));
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.code === "invalid_form_configuration" || error.code === "invalid_document_configuration")
    ) {
      return configurationProblemReadiness(error.message);
    }
    throw error;
  }
}
