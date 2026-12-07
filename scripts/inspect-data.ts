import { all, count, closeDb } from "@civiclayer/database";

const rows = all<{ outcome: string; verification_status: string; c: number }>(
  "SELECT outcome, verification_status, COUNT(*) AS c FROM findings GROUP BY outcome, verification_status ORDER BY c DESC",
);
console.log("findings by outcome/verification:", rows);
console.log("citation coverage:", all("SELECT COUNT(*) AS c, SUM(CASE WHEN regulation_section_id IS NOT NULL THEN 1 ELSE 0 END) AS cited, SUM(CASE WHEN bbox_json IS NOT NULL THEN 1 ELSE 0 END) AS boxed FROM findings"));
console.log("documents by category:", all("SELECT category, COUNT(*) c FROM documents GROUP BY category"));
console.log("pages:", all("SELECT COUNT(*) c, SUM(has_text_layer) text_pages, SUM(CASE WHEN text_boxes_json IS NOT NULL THEN 1 ELSE 0 END) boxed FROM document_pages"));
console.log("statuses:", all("SELECT status, COUNT(*) c FROM permits GROUP BY status ORDER BY c DESC"));
console.log("overdue:", count("SELECT COUNT(*) c FROM permits WHERE target_review_at < ? AND status NOT IN ('COMPLETED','WITHDRAWN','DENIED','EXPIRED','DRAFT')", [new Date().toISOString()]));
console.log("corrections:", all("SELECT status, COUNT(*) c FROM correction_notices GROUP BY status"));
console.log("inspections:", all("SELECT status, COUNT(*) c FROM inspections GROUP BY status"));
console.log("audit:", count("SELECT COUNT(*) c FROM audit_events"));
console.log("chunks:", count("SELECT COUNT(*) c FROM knowledge_chunks"));
console.log("evals:", all("SELECT metrics_json FROM evaluation_runs"));
console.log("sample finding:", all("SELECT title, explanation, code_ref, section_no, evidence_page, bbox_json FROM findings f LEFT JOIN regulations r ON r.id=f.regulation_id WHERE outcome='potential_noncompliance' LIMIT 2"));
console.log("metrics:", all("SELECT status, assigned_reviewer_id, target_review_at, submitted_at FROM permits WHERE status='DEPARTMENT_REVIEW' LIMIT 3"));
closeDb();
