/*
 * Browser-local demonstration store. This is synthetic state for the public
 * showcase only; it is not secure, not audited, and must never hold real
 * government records or personal information.
 */
(function () {
  "use strict";

  const D = window.CivicDemoData;
  const KEY = "civiclayer.demo.v3";
  const listeners = new Set();
  let state = load();

  function load() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === D.SCHEMA_VERSION && Array.isArray(parsed.permits) && Array.isArray(parsed.findings)) {
          return parsed;
        }
      }
    } catch (error) {
      // Corrupt or unavailable storage falls back to a clean synthetic seed.
    }
    return D.buildSeed();
  }

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (error) {
      // The demonstration still works in memory when storage is unavailable.
    }
    listeners.forEach((listener) => listener(state));
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function get() {
    return state;
  }

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
  }

  function permit(permitId) {
    return state.permits.find((candidate) => candidate.id === permitId) || null;
  }

  function recordActivity(permitId, text) {
    state.activity.unshift({
      id: uid("act"),
      permitId,
      at: D.TODAY,
      text,
    });
    state.activity = state.activity.slice(0, 60);
  }

  function touch(item) {
    item.updatedAt = D.TODAY;
  }

  function findingsFor(permitId) {
    const record = permit(permitId);
    if (!record || !record.reviewRun) return [];
    return state.findings.filter((finding) => finding.permitId === permitId);
  }

  function documentsFor(permitId) {
    return state.documents
      .filter((document) => document.permitId === permitId)
      .sort((a, b) => a.version - b.version);
  }

  function documentFor(permitId, version) {
    const documents = documentsFor(permitId);
    if (!documents.length) return null;
    return documents.find((document) => document.version === version) || documents[documents.length - 1];
  }

  function correctionsFor(permitId) {
    return state.corrections.filter((correction) => correction.permitId === permitId);
  }

  function correction(correctionId) {
    return state.corrections.find((candidate) => candidate.id === correctionId) || null;
  }

  function openCorrectionItems(permitId) {
    return correctionsFor(permitId).flatMap((notice) =>
      notice.items.filter((item) => item.status !== "resolved").map((item) => ({ ...item, notice })),
    );
  }

  function pendingFindings(permitId) {
    return findingsFor(permitId).filter((finding) => finding.disposition === "pending");
  }

  function confirmedFindings(permitId) {
    return findingsFor(permitId).filter((finding) => finding.disposition === "confirmed" || finding.disposition === "modified");
  }

  function runReview(permitId) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    record.reviewRun = true;
    touch(record);
    recordActivity(permitId, "Simulated AI review completed; findings are recommendations pending human disposition.");
    save();
    return { ok: true };
  }

  function dispositionFinding(findingId, disposition, note) {
    const finding = state.findings.find((candidate) => candidate.id === findingId);
    if (!finding) return { ok: false, message: "Finding not found." };
    finding.disposition = disposition;
    finding.note = note || "";
    recordActivity(finding.permitId, `Finding “${finding.title}” marked ${disposition} by a human reviewer.`);
    save();
    return { ok: true };
  }

  function createCorrection(permitId) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    const confirmed = confirmedFindings(permitId);
    const unresolved = confirmed.filter(
      (finding) =>
        !correctionsFor(permitId).some((existing) =>
          existing.items.some((item) => item.findingId === finding.id && item.status === "resolved"),
        ),
    );
    if (!confirmed.length) return { ok: false, message: "Confirm at least one finding before issuing a correction notice." };
    if (!unresolved.length) return { ok: false, message: "Every confirmed finding already has a resolved correction item." };
    if (openCorrectionItems(permitId).length) return { ok: false, message: "Resolve the open correction item first." };
    const notice = {
      id: uid("corr"),
      permitId,
      number: `COR-2026-${String(state.corrections.length + 15).padStart(3, "0")}`,
      status: "sent",
      createdAt: D.TODAY,
      summary: unresolved.map((finding) => finding.title).join(" · "),
      items: unresolved.map((finding) => ({
        id: uid("ci"),
        findingId: finding.id,
        status: "open",
        responseNote: "",
        documentId: "",
        resolvedNote: "",
      })),
    };
    state.corrections.push(notice);
    record.status = "CORRECTIONS_REQUIRED";
    touch(record);
    recordActivity(permitId, `Correction notice ${notice.number} sent to the applicant with ${notice.items.length} item(s).`);
    save();
    return { ok: true, correction: notice };
  }

  function respondToCorrection(correctionId, itemId, note, documentId) {
    const notice = correction(correctionId);
    if (!notice) return { ok: false, message: "Correction notice not found." };
    const item = notice.items.find((candidate) => candidate.id === itemId);
    if (!item) return { ok: false, message: "Correction item not found." };
    if (!note || note.trim().length < 10) return { ok: false, message: "Describe the change in at least 10 characters." };
    item.status = "responded";
    item.responseNote = note.trim();
    item.documentId = documentId || "";
    notice.status = "responded";
    const record = permit(notice.permitId);
    if (record) {
      record.status = "RESUBMITTED";
      touch(record);
      recordActivity(record.id, `Applicant responded to ${notice.number} and resubmitted the application.`);
    }
    save();
    return { ok: true };
  }

  function resolveCorrectionItem(correctionId, itemId, note) {
    const notice = correction(correctionId);
    if (!notice) return { ok: false, message: "Correction notice not found." };
    const item = notice.items.find((candidate) => candidate.id === itemId);
    if (!item) return { ok: false, message: "Correction item not found." };
    if (item.status !== "responded") return { ok: false, message: "The applicant has not responded to this item yet." };
    item.status = "resolved";
    item.resolvedNote = note || "Response verified by the reviewer.";
    if (notice.items.every((candidate) => candidate.status === "resolved")) {
      notice.status = "resolved";
    }
    const record = permit(notice.permitId);
    if (record) {
      if (notice.status === "resolved" && ["RESUBMITTED", "CORRECTIONS_REQUIRED"].includes(record.status)) {
        record.status = "FINAL_REVIEW";
        recordActivity(record.id, "All correction items verified; advanced to final human review.");
      }
      touch(record);
      recordActivity(record.id, `Reviewer accepted the response to ${notice.number}; item resolved.`);
    }
    save();
    return { ok: true };
  }

  function canAdvanceToFinal(permitId) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    if (!["DEPARTMENT_REVIEW", "RESUBMITTED"].includes(record.status)) {
      return { ok: false, message: "This application is not in department review." };
    }
    if (pendingFindings(permitId).length) {
      return { ok: false, message: `${pendingFindings(permitId).length} finding(s) still need a disposition.` };
    }
    if (openCorrectionItems(permitId).length) {
      return { ok: false, message: `${openCorrectionItems(permitId).length} correction item(s) remain open.` };
    }
    return { ok: true };
  }

  function advanceToFinal(permitId) {
    const check = canAdvanceToFinal(permitId);
    if (!check.ok) return check;
    const record = permit(permitId);
    record.status = "FINAL_REVIEW";
    touch(record);
    recordActivity(permitId, "Advanced to final review after all findings and corrections were reviewed by a person.");
    save();
    return { ok: true };
  }

  function canApprove(permitId) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    if (record.status !== "FINAL_REVIEW") return { ok: false, message: "Only a final-review application can be approved." };
    if (pendingFindings(permitId).length) {
      return { ok: false, message: `${pendingFindings(permitId).length} finding(s) still need a reviewer disposition.` };
    }
    if (openCorrectionItems(permitId).length) {
      return { ok: false, message: `${openCorrectionItems(permitId).length} correction item(s) remain open.` };
    }
    return { ok: true };
  }

  function approve(permitId, reason) {
    const check = canApprove(permitId);
    if (!check.ok) return check;
    if (!reason || reason.trim().length < 5) return { ok: false, message: "A written reason is required for this decision." };
    const record = permit(permitId);
    record.status = "APPROVED";
    record.decisionReason = reason.trim();
    record.decidedAt = D.TODAY;
    touch(record);
    recordActivity(permitId, "A human administrator approved the application with a recorded reason.");
    save();
    return { ok: true };
  }

  function issue(permitId) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    if (record.status !== "APPROVED") return { ok: false, message: "Approval must be recorded before issuance." };
    record.status = "ISSUED";
    record.issuedAt = D.TODAY;
    touch(record);
    recordActivity(permitId, "Permit issued as a separate human decision.");
    save();
    return { ok: true };
  }

  function createApplication(input) {
    const record = {
      id: uid("permit"),
      number: `BLD-2026-${String(state.permits.length + 110).padStart(4, "0")}`,
      type: input.type || "Residential addition",
      department: "Building",
      address: input.address,
      applicant: D.APPLICANT.name,
      applicantEmail: D.APPLICANT.email,
      description: input.description,
      status: "SUBMITTED",
      submittedAt: D.TODAY,
      targetAt: "2027-01-04",
      updatedAt: D.TODAY,
      valuation: Number(input.valuation) || 0,
      reviewer: "Unassigned",
      reviewRun: false,
      decisionReason: "",
    };
    state.permits.unshift(record);
    state.documents.push({
      id: uid("doc"),
      permitId: record.id,
      name: "Synthetic plan set",
      version: 1,
      uploadedAt: D.TODAY,
      changed: [],
      pages: D.DOCUMENT_PAGES.map((page) => ({ ...page, title: page.title, subtitle: input.address })),
    });
    recordActivity(record.id, "Applicant submitted a new synthetic application through the public demo.");
    save();
    return { ok: true, permitId: record.id };
  }

  function scheduleInspection(permitId, type, date) {
    const record = permit(permitId);
    if (!record) return { ok: false, message: "Application not found." };
    if (!["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS"].includes(record.status)) {
      return { ok: false, message: "Inspections open after the permit is issued." };
    }
    state.inspections.unshift({
      id: uid("insp"),
      permitId,
      type: type || "Progress inspection",
      scheduledFor: date || D.TODAY,
      inspector: "Elena Ortiz",
      status: "scheduled",
      notes: "",
      checklist: [
        { label: "Verify the site against the synthetic approved plan", done: false },
        { label: "Record measurements and photographs", done: false },
        { label: "Note any correction required before the next phase", done: false },
      ],
    });
    record.status = "INSPECTION_PENDING";
    touch(record);
    recordActivity(permitId, `Inspection requested: ${type || "progress inspection"}.`);
    save();
    return { ok: true };
  }

  function toggleChecklist(inspectionId, index) {
    const inspection = state.inspections.find((candidate) => candidate.id === inspectionId);
    if (!inspection || !inspection.checklist[index]) return;
    inspection.checklist[index].done = !inspection.checklist[index].done;
    save();
  }

  function completeInspection(inspectionId, result, notes) {
    const inspection = state.inspections.find((candidate) => candidate.id === inspectionId);
    if (!inspection) return { ok: false, message: "Inspection not found." };
    inspection.status = result;
    inspection.notes = notes || "";
    const record = permit(inspection.permitId);
    if (record) {
      record.status = result === "passed" ? "COMPLETED" : "INSPECTIONS_IN_PROGRESS";
      touch(record);
      recordActivity(record.id, `Inspection ${inspection.type} recorded as ${result}.`);
    }
    save();
    return { ok: true };
  }

  function createRequest(input) {
    const request = {
      id: uid("sr"),
      ref: `311-2026-${String(state.requests.length + 43).padStart(4, "0")}`,
      category: input.category,
      address: input.address,
      description: input.description,
      status: "Submitted",
      createdAt: D.TODAY,
    };
    state.requests.unshift(request);
    save();
    return { ok: true, request };
  }

  function saveWorkflow(workflow) {
    const index = state.workflows.findIndex((candidate) => candidate.id === workflow.id);
    if (index >= 0) state.workflows[index] = workflow;
    else state.workflows.push(workflow);
    save();
  }

  function selectWorkflow(id) {
    state.activeWorkflowId = id;
    save();
  }

  function reset() {
    state = D.buildSeed();
    save();
  }

  function median(values) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function analytics(filters) {
    const range = filters && filters.range ? filters.range : "90";
    const department = filters && filters.department ? filters.department : "all";
    const type = filters && filters.type ? filters.type : "all";
    const cutoff = range === "all" ? "0000-00-00" : new Date(new Date(D.TODAY).getTime() - Number(range) * 86400000).toISOString().slice(0, 10);
    const permits = state.permits.filter((record) => {
      if (record.submittedAt < cutoff) return false;
      if (department !== "all" && record.department !== department) return false;
      if (type !== "all" && record.type !== type) return false;
      return true;
    });
    const ids = new Set(permits.map((record) => record.id));
    const findings = state.findings.filter((finding) => ids.has(finding.permitId) && permit(finding.permitId) && permit(finding.permitId).reviewRun);
    const completed = permits.filter((record) => record.decidedAt);
    const durations = completed.map((record) => Math.max(0, (new Date(record.decidedAt) - new Date(record.submittedAt)) / 86400000));
    const open = permits.filter((record) => !["COMPLETED", "WITHDRAWN", "DENIED", "EXPIRED"].includes(record.status));
    const corrections = permits.filter((record) => state.corrections.some((notice) => notice.permitId === record.id));
    const byDepartment = {};
    permits.forEach((record) => {
      byDepartment[record.department] = (byDepartment[record.department] || 0) + 1;
    });
    const months = {};
    for (let index = 5; index >= 0; index -= 1) {
      const date = new Date(D.TODAY);
      date.setMonth(date.getMonth() - index);
      const key = date.toISOString().slice(0, 7);
      months[key] = 0;
    }
    permits.forEach((record) => {
      const key = record.submittedAt.slice(0, 7);
      if (key in months) months[key] += 1;
    });
    const dispositions = { pending: 0, confirmed: 0, dismissed: 0, modified: 0 };
    findings.forEach((finding) => {
      dispositions[finding.disposition] = (dispositions[finding.disposition] || 0) + 1;
    });
    return {
      permits,
      total: permits.length,
      open: open.length,
      decided: completed.length,
      medianDays: median(durations),
      corrections: corrections.length,
      correctionRate: permits.length ? corrections.length / permits.length : 0,
      pendingFindings: dispositions.pending,
      dispositions,
      byDepartment: Object.entries(byDepartment).map(([label, value]) => ({ label, value })),
      months: Object.entries(months).map(([label, value]) => ({ label, value })),
    };
  }

  window.CivicDemoStore = {
    subscribe,
    get,
    reset,
    permit,
    findingsFor,
    documentsFor,
    documentFor,
    correctionsFor,
    correction,
    openCorrectionItems,
    pendingFindings,
    confirmedFindings,
    runReview,
    dispositionFinding,
    createCorrection,
    respondToCorrection,
    resolveCorrectionItem,
    canAdvanceToFinal,
    advanceToFinal,
    canApprove,
    approve,
    issue,
    createApplication,
    scheduleInspection,
    toggleChecklist,
    completeInspection,
    createRequest,
    saveWorkflow,
    selectWorkflow,
    analytics,
    uid,
  };
})();
