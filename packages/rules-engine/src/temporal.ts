/**
 * Temporal regulatory intelligence.
 *
 * Regulations are versioned records with an effective window. This module
 * answers "which approved version was in force on the submission date?" and
 * reports conflicting or incomplete metadata instead of choosing a winner. It
 * never decides legal precedence: an overlap, a missing date, or a failed
 * supersession chain goes to a person.
 *
 * `recordedAt` is when CivicLayer learned about a version; `effectiveFrom` is
 * when the jurisdiction says it took effect. The two are kept separate so a
 * backdated import is visible.
 */

export type TemporalDecision =
  | "resolved"
  | "no_version_in_force"
  | "not_yet_effective"
  | "conflicting_versions"
  | "missing_dates"
  | "not_approved"
  | "invalid_date";

export interface RegulatoryVersionRecord {
  id: string;
  codeRef: string;
  version: number;
  /** approved | draft | superseded | repealed | … */
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersedesId?: string | null;
  /** When CivicLayer imported or recorded the version, not when it became law. */
  recordedAt?: string | null;
  sectionIds?: string[];
}

export interface TemporalResolution {
  codeRef: string;
  onDate: string;
  decision: TemporalDecision;
  version: RegulatoryVersionRecord | null;
  candidates: RegulatoryVersionRecord[];
  pending: RegulatoryVersionRecord[];
  superseded: RegulatoryVersionRecord[];
  requiresHumanReview: boolean;
  reasoning: string;
}

export interface TimelineIssue {
  kind:
    | "missing_effective_from"
    | "invalid_range"
    | "overlapping_versions"
    | "duplicate_version_number"
    | "dangling_supersedes"
    | "supersedes_cycle"
    | "gap_between_versions"
    | "recorded_after_effective";
  severity: "blocking" | "warning" | "note";
  codeRef: string;
  versionIds: string[];
  detail: string;
}

export interface TimelineAssessment {
  issues: TimelineIssue[];
  requiresHumanReview: boolean;
  versionCount: number;
  codeRefs: string[];
}

export interface RegulatoryChange {
  codeRef: string;
  versionId: string;
  version: number;
  date: string;
  kind: "started" | "ended";
}

export interface ChangeSet {
  from: string;
  to: string;
  started: RegulatoryChange[];
  ended: RegulatoryChange[];
  undated: { codeRef: string; versionId: string; version: number }[];
  valid: boolean;
  reason: string | null;
}

export interface CitedRule {
  ruleKey: string;
  codeRef: string;
  sectionId?: string | null;
}

export interface StaleRuleReference {
  ruleKey: string;
  codeRef: string;
  citedVersionId: string | null;
  replacementVersionId: string | null;
  reason: string;
}

export interface ActiveReviewRecord {
  permitId: string;
  status: string;
  submittedAt: string;
  sectionIds: string[];
}

export interface AffectedReview {
  permitId: string;
  submittedAt: string;
  updateVersionIds: string[];
  reason: string;
}

export interface UpdateImpact {
  affected: AffectedReview[];
  undetermined: { permitId: string; reason: string }[];
}

const TERMINAL_STATUSES = new Set(["ISSUED", "DENIED", "WITHDRAWN", "EXPIRED", "CLOSED"]);

function day(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return null;
  const candidate = match[1] as string;
  const date = new Date(`${candidate}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Round-trip rejects impossible dates such as 2026-02-30, which JavaScript
  // would otherwise normalise into March.
  return date.toISOString().slice(0, 10) === candidate ? candidate : null;
}

export type CitationWindowProblem = "not_approved" | "not_yet_effective" | "superseded" | "invalid_date";

export interface CitationWindowAssessment {
  problem: CitationWindowProblem | null;
  inForce: boolean;
  reason: string | null;
}

/**
 * The single citation-window rule used by the review gate, the sealed
 * assessment, and the experiment. A missing start date is not treated as a
 * failure here; the caller reports it as a limitation because many synthetic
 * sources do not record one.
 */
export function assessCitationWindow(
  citation: { status: string | null; effectiveFrom: string | null; effectiveTo: string | null; codeRef?: string | null },
  submittedAt: string,
): CitationWindowAssessment {
  const submitted = day(submittedAt);
  const label = citation.codeRef ?? "the regulation";
  if (!submitted) {
    return { problem: "invalid_date", inForce: false, reason: `The submission date "${submittedAt}" is not a valid ISO date.` };
  }
  if (citation.status !== "approved") {
    return {
      problem: "not_approved",
      inForce: false,
      reason: `${label} is "${citation.status ?? "unknown"}", not approved.`,
    };
  }
  const from = citation.effectiveFrom ? day(citation.effectiveFrom) : null;
  const to = citation.effectiveTo ? day(citation.effectiveTo) : null;
  if ((citation.effectiveFrom && !from) || (citation.effectiveTo && !to)) {
    return {
      problem: "invalid_date",
      inForce: false,
      reason: `${label} has an effective date that is not a valid ISO date.`,
    };
  }
  if (from && from > submitted) {
    return { problem: "not_yet_effective", inForce: false, reason: `${label} takes effect on ${from}, after submission.` };
  }
  if (to && to < submitted) {
    return { problem: "superseded", inForce: false, reason: `${label} ended on ${to}, before submission.` };
  }
  return { problem: null, inForce: true, reason: null };
}

function approved(versions: RegulatoryVersionRecord[]): RegulatoryVersionRecord[] {
  return versions.filter((version) => version.status === "approved");
}

function inForce(version: RegulatoryVersionRecord, onDate: string): boolean {
  const from = day(version.effectiveFrom);
  const to = day(version.effectiveTo);
  if (!from) return false;
  if (from > onDate) return false;
  if (to && to < onDate) return false;
  return true;
}

function sortVersions(versions: RegulatoryVersionRecord[]): RegulatoryVersionRecord[] {
  return [...versions].sort((left, right) => {
    const leftFrom = day(left.effectiveFrom) ?? "9999-99-99";
    const rightFrom = day(right.effectiveFrom) ?? "9999-99-99";
    if (leftFrom !== rightFrom) return leftFrom < rightFrom ? -1 : 1;
    return left.version - right.version;
  });
}

/** Which approved version of one code reference was in force on a date. */
export function resolveVersionAt(
  versions: RegulatoryVersionRecord[],
  codeRef: string,
  onDate: string,
): TemporalResolution {
  const base = {
    codeRef,
    onDate,
    version: null,
    candidates: [] as RegulatoryVersionRecord[],
    pending: [] as RegulatoryVersionRecord[],
    superseded: [] as RegulatoryVersionRecord[],
  };
  const onDay = day(onDate);
  if (!onDay) {
    return {
      ...base,
      decision: "invalid_date",
      requiresHumanReview: true,
      reasoning: `The date "${onDate}" is not a valid ISO date, so no regulatory version can be resolved.`,
    };
  }
  const forCode = versions.filter((version) => version.codeRef === codeRef);
  if (forCode.length === 0) {
    return {
      ...base,
      decision: "not_approved",
      requiresHumanReview: true,
      reasoning: `No version of ${codeRef} is recorded, so applicability cannot be established.`,
    };
  }
  const approvedVersions = approved(forCode);
  if (approvedVersions.length === 0) {
    return {
      ...base,
      decision: "not_approved",
      superseded: forCode.filter((version) => version.status === "superseded"),
      requiresHumanReview: true,
      reasoning: `${codeRef} has no approved version. A draft or unapproved text cannot support an assessment.`,
    };
  }

  const candidates = approvedVersions.filter((version) => inForce(version, onDay));
  const pending = approvedVersions.filter((version) => {
    const from = day(version.effectiveFrom);
    return from !== null && from > onDay;
  });
  const superseded = approvedVersions.filter((version) => {
    const to = day(version.effectiveTo);
    return to !== null && to < onDay;
  });

  if (candidates.length === 1) {
    return {
      ...base,
      decision: "resolved",
      version: candidates[0] ?? null,
      candidates,
      pending,
      superseded,
      requiresHumanReview: false,
      reasoning: `${codeRef} version ${candidates[0]?.version ?? "?"} was in force on ${onDay}.`,
    };
  }
  if (candidates.length > 1) {
    return {
      ...base,
      decision: "conflicting_versions",
      candidates,
      pending,
      superseded,
      requiresHumanReview: true,
      reasoning: `${candidates.length} approved versions of ${codeRef} overlap on ${onDay}. A person must decide which applies; the system does not infer precedence.`,
    };
  }

  const undated = approvedVersions.filter((version) => !day(version.effectiveFrom));
  if (undated.length > 0) {
    return {
      ...base,
      decision: "missing_dates",
      pending,
      superseded,
      requiresHumanReview: true,
      reasoning: `${codeRef} has no recorded effective start date for ${undated.length} approved version(s). Applicability cannot be established.`,
    };
  }
  if (pending.length > 0 && superseded.length === 0) {
    return {
      ...base,
      decision: "not_yet_effective",
      pending,
      requiresHumanReview: false,
      reasoning: `Every approved version of ${codeRef} takes effect after ${onDay}.`,
    };
  }
  return {
    ...base,
    decision: "no_version_in_force",
    pending,
    superseded,
    requiresHumanReview: false,
    reasoning: `No approved version of ${codeRef} was in force on ${onDay}.`,
  };
}

/** Audit a version set for metadata a reviewer must resolve. */
export function assessTimeline(versions: RegulatoryVersionRecord[]): TimelineAssessment {
  const issues: TimelineIssue[] = [];
  const byCode = new Map<string, RegulatoryVersionRecord[]>();
  for (const version of versions) {
    const list = byCode.get(version.codeRef) ?? [];
    list.push(version);
    byCode.set(version.codeRef, list);
  }
  const ids = new Map(versions.map((version) => [version.id, version]));

  for (const [codeRef, group] of byCode) {
    const approvedGroup = approved(group);
    for (const version of approvedGroup) {
      if (!day(version.effectiveFrom)) {
        issues.push({
          kind: "missing_effective_from",
          severity: "blocking",
          codeRef,
          versionIds: [version.id],
          detail: `Version ${version.version} of ${codeRef} has no effective start date.`,
        });
      }
      const from = day(version.effectiveFrom);
      const to = day(version.effectiveTo);
      if (from && to && from > to) {
        issues.push({
          kind: "invalid_range",
          severity: "blocking",
          codeRef,
          versionIds: [version.id],
          detail: `Version ${version.version} of ${codeRef} ends (${to}) before it starts (${from}).`,
        });
      }
      const recorded = day(version.recordedAt);
      if (recorded && from && recorded > from) {
        issues.push({
          kind: "recorded_after_effective",
          severity: "note",
          codeRef,
          versionIds: [version.id],
          detail: `Version ${version.version} was recorded on ${recorded}, after its ${from} effective date. Historical applicability uses the effective date, not the import date.`,
        });
      }
    }

    const sorted = sortVersions(approvedGroup).filter((version) => day(version.effectiveFrom));
    for (let index = 0; index < sorted.length; index += 1) {
      const current = sorted[index];
      if (!current) continue;
      const currentTo = day(current.effectiveTo) ?? "9999-12-31";
      for (let next = index + 1; next < sorted.length; next += 1) {
        const other = sorted[next];
        if (!other) continue;
        const otherFrom = day(other.effectiveFrom);
        if (!otherFrom) continue;
        if (otherFrom <= currentTo) {
          issues.push({
            kind: "overlapping_versions",
            severity: "blocking",
            codeRef,
            versionIds: [current.id, other.id],
            detail: `Versions ${current.version} and ${other.version} of ${codeRef} overlap. The system will not choose which applies.`,
          });
        }
      }
      const following = sorted[index + 1];
      if (following && current.effectiveTo) {
        const nextFrom = day(following.effectiveFrom);
        const currentEnd = day(current.effectiveTo);
        if (nextFrom && currentEnd && Date.parse(nextFrom) - Date.parse(currentEnd) > 86_400_000) {
          issues.push({
            kind: "gap_between_versions",
            severity: "warning",
            codeRef,
            versionIds: [current.id, following.id],
            detail: `No approved version of ${codeRef} is recorded between ${currentEnd} and ${nextFrom}.`,
          });
        }
      }
    }

    const seen = new Map<number, string>();
    for (const version of group) {
      const existing = seen.get(version.version);
      if (existing) {
        issues.push({
          kind: "duplicate_version_number",
          severity: "blocking",
          codeRef,
          versionIds: [existing, version.id],
          detail: `Two records claim version ${version.version} of ${codeRef}.`,
        });
      } else {
        seen.set(version.version, version.id);
      }
    }

    for (const version of group) {
      if (!version.supersedesId) continue;
      const target = ids.get(version.supersedesId);
      if (!target || target.codeRef !== codeRef) {
        issues.push({
          kind: "dangling_supersedes",
          severity: "blocking",
          codeRef,
          versionIds: [version.id],
          detail: `Version ${version.version} supersedes ${version.supersedesId}, which is not a version of ${codeRef}.`,
        });
      }
    }

    for (const version of group) {
      const seenChain = new Set<string>([version.id]);
      let cursor = version.supersedesId ?? null;
      while (cursor) {
        if (seenChain.has(cursor)) {
          issues.push({
            kind: "supersedes_cycle",
            severity: "blocking",
            codeRef,
            versionIds: [...seenChain],
            detail: `The supersession chain that includes version ${version.version} of ${codeRef} loops.`,
          });
          break;
        }
        seenChain.add(cursor);
        cursor = ids.get(cursor)?.supersedesId ?? null;
      }
    }
  }

  return {
    issues,
    requiresHumanReview: issues.some((issue) => issue.severity === "blocking"),
    versionCount: versions.length,
    codeRefs: [...byCode.keys()].sort(),
  };
}

/** Versions that started or ended inside a date range. */
export function changesBetween(versions: RegulatoryVersionRecord[], from: string, to: string): ChangeSet {
  const fromDay = day(from);
  const toDay = day(to);
  if (!fromDay || !toDay) {
    return {
      from,
      to,
      started: [],
      ended: [],
      undated: [],
      valid: false,
      reason: "Both bounds must be valid ISO dates.",
    };
  }
  if (fromDay > toDay) {
    return { from, to, started: [], ended: [], undated: [], valid: false, reason: "The start date is after the end date." };
  }
  const started: RegulatoryChange[] = [];
  const ended: RegulatoryChange[] = [];
  const undated: ChangeSet["undated"] = [];
  for (const version of versions) {
    if (version.status !== "approved") continue;
    const start = day(version.effectiveFrom);
    const end = day(version.effectiveTo);
    if (!start) {
      undated.push({ codeRef: version.codeRef, versionId: version.id, version: version.version });
      continue;
    }
    if (start >= fromDay && start <= toDay) {
      started.push({ codeRef: version.codeRef, versionId: version.id, version: version.version, date: start, kind: "started" });
    }
    if (end && end >= fromDay && end <= toDay) {
      ended.push({ codeRef: version.codeRef, versionId: version.id, version: version.version, date: end, kind: "ended" });
    }
  }
  return {
    from: fromDay,
    to: toDay,
    started: started.sort((left, right) => left.date.localeCompare(right.date)),
    ended: ended.sort((left, right) => left.date.localeCompare(right.date)),
    undated,
    valid: true,
    reason: null,
  };
}

/** Rules whose cited version is no longer in force while a replacement exists. */
export function rulesReferencingSuperseded(
  rules: CitedRule[],
  versions: RegulatoryVersionRecord[],
  onDate: string,
): StaleRuleReference[] {
  const onDay = day(onDate);
  if (!onDay) return [];
  const stale: StaleRuleReference[] = [];
  for (const rule of rules) {
    const forCode = versions.filter((version) => version.codeRef === rule.codeRef);
    const bySection = rule.sectionId
      ? forCode.find((version) => version.sectionIds?.includes(rule.sectionId ?? ""))
      : undefined;
    if (rule.sectionId && !bySection) {
      const replacement = resolveVersionAt(versions, rule.codeRef, onDay).version;
      stale.push({
        ruleKey: rule.ruleKey,
        codeRef: rule.codeRef,
        citedVersionId: null,
        replacementVersionId: replacement?.id ?? null,
        reason: "The cited section is not part of any recorded version of this code reference.",
      });
      continue;
    }
    const cited = bySection ?? sortVersions(forCode).filter((version) => version.status === "approved").at(-1) ?? null;
    if (!cited) continue;
    const replacement = resolveVersionAt(versions, rule.codeRef, onDay).version;
    const start = day(cited.effectiveFrom);
    const end = day(cited.effectiveTo);
    let reason: string | null = null;
    if (cited.status !== "approved") reason = `The cited version is ${cited.status}, not approved.`;
    else if (!start) reason = "The cited version has no effective start date.";
    else if (start > onDay) reason = `The cited version does not take effect until ${start}.`;
    else if (end && end < onDay) reason = `The cited version ended on ${end}.`;
    if (!reason) continue;
    stale.push({
      ruleKey: rule.ruleKey,
      codeRef: rule.codeRef,
      citedVersionId: cited.id,
      replacementVersionId: replacement && replacement.id !== cited.id ? replacement.id : null,
      reason,
    });
  }
  return stale;
}

/**
 * Active reviews that cite a section changed by an approved update.
 *
 * The caller supplies the sections each review cited. A review submitted before
 * the update is reported; a review submitted after it is not, because the newer
 * version was already available. A review whose submission date is missing is
 * reported as undetermined instead of being assumed either way.
 */
export function reviewsAffectedByUpdate(
  reviews: ActiveReviewRecord[],
  updates: RegulatoryVersionRecord[],
  options: { activeStatuses?: string[] } = {},
): UpdateImpact {
  const active = options.activeStatuses ? new Set(options.activeStatuses) : null;
  const affected: AffectedReview[] = [];
  const undetermined: UpdateImpact["undetermined"] = [];
  for (const review of reviews) {
    if (active) {
      if (!active.has(review.status)) continue;
    } else if (TERMINAL_STATUSES.has(review.status) || review.status === "DRAFT") {
      continue;
    }
    const submitted = day(review.submittedAt);
    if (!submitted) {
      undetermined.push({ permitId: review.permitId, reason: "The review has no submission date." });
      continue;
    }
    const hits: RegulatoryVersionRecord[] = [];
    for (const update of updates) {
      if (update.status !== "approved") continue;
      if (!update.sectionIds || update.sectionIds.length === 0) continue;
      const overlaps = update.sectionIds.some((sectionId) => review.sectionIds.includes(sectionId));
      if (!overlaps) continue;
      const effectiveFrom = day(update.effectiveFrom);
      if (!effectiveFrom) {
        undetermined.push({
          permitId: review.permitId,
          reason: `Update ${update.id} has no effective date, so its impact cannot be dated.`,
        });
        continue;
      }
      if (submitted < effectiveFrom) hits.push(update);
    }
    if (hits.length > 0) {
      affected.push({
        permitId: review.permitId,
        submittedAt: review.submittedAt,
        updateVersionIds: hits.map((update) => update.id),
        reason: `${hits.length} approved update(s) took effect after this review was submitted. Preserve the historical assessment and ask a reviewer whether re-evaluation is required.`,
      });
    }
  }
  return { affected, undetermined };
}

/** A stable label for the UI. Never says that the system chose a legal version. */
export function temporalDecisionLabel(decision: TemporalDecision): string {
  switch (decision) {
    case "resolved":
      return "Version in force";
    case "no_version_in_force":
      return "No version in force";
    case "not_yet_effective":
      return "Not yet effective";
    case "conflicting_versions":
      return "Conflicting versions";
    case "missing_dates":
      return "Missing effective dates";
    case "not_approved":
      return "No approved version";
    case "invalid_date":
      return "Invalid date";
    default:
      return "Unknown";
  }
}
