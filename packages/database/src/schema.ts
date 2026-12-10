/**
 * CivicLayer relational schema (SQLite dialect).
 *
 * Design notes
 * - Every tenant-owned row carries municipality_id (and org_id where relevant)
 *   so isolation can be enforced with a single predicate at the data layer.
 * - Timestamps are ISO-8601 UTC strings: sortable, readable, timezone-free.
 * - Money is stored in integer cents.
 * - Audit rows are hash-chained (prev_hash -> hash) so tampering is detectable
 *   without a separate ledger service.
 * - This is the only schema implementation. There is no Postgres translation,
 *   pgvector, or PostGIS path in this repository; a production port would have
 *   to be written and executed, not derived from this file.
 */

export const SCHEMA_VERSION = 6;

export const SCHEMA_SQL = /* sql */ `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL DEFAULT 'pilot',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS municipalities (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,
  jurisdiction_code TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
  population INTEGER,
  is_demo INTEGER NOT NULL DEFAULT 0,
  data_notice TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_municipalities_org ON municipalities(org_id);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified_at TEXT,
  is_platform_operator INTEGER NOT NULL DEFAULT 0,
  avatar_color TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  disabled_at TEXT
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  municipality_id TEXT REFERENCES municipalities(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  title TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  UNIQUE(user_id, org_id)
);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_muni ON memberships(municipality_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  active_org_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  ip TEXT,
  user_agent TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  municipality_id TEXT,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  department_id TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invitations_org ON invitations(org_id);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applicant_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  phone TEXT,
  company TEXT,
  address_line1 TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL REFERENCES municipalities(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  description TEXT,
  review_sla_days INTEGER NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL,
  UNIQUE(municipality_id, code)
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  address_line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  parcel_id TEXT,
  zoning TEXT,
  lot_area_sqft INTEGER,
  year_built INTEGER,
  latitude REAL,
  longitude REAL,
  geometry_json TEXT,
  data_source TEXT NOT NULL DEFAULT 'manual',
  source_updated_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_properties_muni ON properties(municipality_id);
CREATE INDEX IF NOT EXISTS idx_properties_parcel ON properties(municipality_id, parcel_id);

CREATE TABLE IF NOT EXISTS permit_types (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  requires_plans INTEGER NOT NULL DEFAULT 1,
  requires_zoning_review INTEGER NOT NULL DEFAULT 1,
  sla_days INTEGER NOT NULL DEFAULT 20,
  fee_cents INTEGER NOT NULL DEFAULT 0,
  form_schema_json TEXT NOT NULL DEFAULT '[]',
  required_documents_json TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE(municipality_id, code)
);

CREATE TABLE IF NOT EXISTS permits (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_number TEXT NOT NULL,
  permit_type_id TEXT NOT NULL REFERENCES permit_types(id),
  property_id TEXT NOT NULL REFERENCES properties(id),
  applicant_user_id TEXT REFERENCES users(id),
  applicant_name TEXT NOT NULL,
  applicant_email TEXT NOT NULL,
  applicant_phone TEXT,
  applicant_relationship TEXT,
  description TEXT NOT NULL,
  valuation_cents INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  previous_status TEXT,
  assigned_reviewer_id TEXT,
  assigned_department_id TEXT,
  priority TEXT NOT NULL DEFAULT 'normal',
  submitted_at TEXT,
  target_review_at TEXT,
  decided_at TEXT,
  issued_at TEXT,
  expires_at TEXT,
  closed_at TEXT,
  sla_days INTEGER NOT NULL DEFAULT 20,
  ai_summary TEXT,
  risk_level TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  UNIQUE(municipality_id, permit_number)
);
CREATE INDEX IF NOT EXISTS idx_permits_muni_status ON permits(municipality_id, status);
CREATE INDEX IF NOT EXISTS idx_permits_muni_submitted ON permits(municipality_id, submitted_at);
CREATE INDEX IF NOT EXISTS idx_permits_assigned ON permits(assigned_reviewer_id);
CREATE INDEX IF NOT EXISTS idx_permits_applicant ON permits(applicant_user_id);
CREATE INDEX IF NOT EXISTS idx_permits_target ON permits(municipality_id, target_review_at);

CREATE TABLE IF NOT EXISTS application_answers (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  field_key TEXT NOT NULL,
  value TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(permit_id, field_key)
);

CREATE TABLE IF NOT EXISTS application_declarations (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  declaration_text TEXT NOT NULL,
  signature_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_declarations_permit ON application_declarations(permit_id);

CREATE TABLE IF NOT EXISTS permit_status_history (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  trigger TEXT,
  actor_user_id TEXT,
  actor_role TEXT,
  reason TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_status_history_permit ON permit_status_history(permit_id, created_at);

CREATE TABLE IF NOT EXISTS permit_assignments (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  department_id TEXT,
  role TEXT NOT NULL DEFAULT 'reviewer',
  assigned_by TEXT,
  assigned_at TEXT NOT NULL,
  unassigned_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_assignments_permit ON permit_assignments(permit_id);

CREATE TABLE IF NOT EXISTS review_tasks (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  department_id TEXT,
  assignee_id TEXT,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'review',
  status TEXT NOT NULL DEFAULT 'open',
  due_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON review_tasks(assignee_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_permit ON review_tasks(permit_id);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'unknown',
  current_version_id TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_documents_permit ON documents(permit_id);
CREATE INDEX IF NOT EXISTS idx_documents_muni ON documents(municipality_id);

CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  uploaded_by TEXT,
  uploaded_at TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'queued',
  page_count INTEGER,
  used_ocr INTEGER NOT NULL DEFAULT 0,
  extraction_error TEXT,
  supersedes_version_id TEXT,
  change_note TEXT,
  UNIQUE(document_id, version_no)
);
CREATE INDEX IF NOT EXISTS idx_versions_document ON document_versions(document_id);

CREATE TABLE IF NOT EXISTS document_pages (
  id TEXT PRIMARY KEY,
  document_version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  page_no INTEGER NOT NULL,
  width REAL NOT NULL,
  height REAL NOT NULL,
  rotation INTEGER NOT NULL DEFAULT 0,
  text TEXT,
  has_text_layer INTEGER NOT NULL DEFAULT 1,
  text_boxes_json TEXT,
  UNIQUE(document_version_id, page_no)
);

CREATE TABLE IF NOT EXISTS document_annotations (
  id TEXT PRIMARY KEY,
  document_version_id TEXT NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  page_no INTEGER NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  width REAL NOT NULL,
  height REAL NOT NULL,
  kind TEXT NOT NULL DEFAULT 'region',
  color TEXT,
  label TEXT,
  note TEXT,
  finding_id TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_annotations_version ON document_annotations(document_version_id);

CREATE TABLE IF NOT EXISTS extracted_fields (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  document_version_id TEXT,
  page_no INTEGER,
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  raw_value TEXT,
  normalized_value TEXT,
  unit TEXT,
  method TEXT NOT NULL DEFAULT 'text_rule',
  evidence_excerpt TEXT,
  bbox_json TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_extracted_permit ON extracted_fields(permit_id, field_key);

CREATE TABLE IF NOT EXISTS regulations (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  code_ref TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'zoning',
  authority_level TEXT NOT NULL DEFAULT 'code',
  source_url TEXT,
  source_name TEXT,
  effective_from TEXT,
  effective_to TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  approved_by TEXT,
  approved_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  supersedes_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_regulations_muni ON regulations(municipality_id, status);

CREATE TABLE IF NOT EXISTS regulation_sections (
  id TEXT PRIMARY KEY,
  regulation_id TEXT NOT NULL REFERENCES regulations(id) ON DELETE CASCADE,
  section_no TEXT NOT NULL,
  heading TEXT NOT NULL,
  text TEXT NOT NULL,
  keywords TEXT,
  embedding_json TEXT,
  embedding_model TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sections_regulation ON regulation_sections(regulation_id);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT,
  kind TEXT NOT NULL DEFAULT 'code',
  status TEXT NOT NULL DEFAULT 'draft',
  regulation_id TEXT,
  imported_by TEXT,
  imported_at TEXT NOT NULL,
  checksum TEXT,
  license_note TEXT,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_sources_muni ON knowledge_sources(municipality_id, status);

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  source_id TEXT REFERENCES knowledge_sources(id) ON DELETE CASCADE,
  regulation_id TEXT,
  section_id TEXT,
  heading TEXT NOT NULL,
  text TEXT NOT NULL,
  token_count INTEGER NOT NULL DEFAULT 0,
  embedding_json TEXT,
  embedding_model TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_muni ON knowledge_chunks(municipality_id);

CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(
  chunk_id UNINDEXED,
  heading,
  text,
  tokenize='porter unicode61'
);

CREATE TABLE IF NOT EXISTS compliance_rules (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'zoning',
  severity TEXT NOT NULL DEFAULT 'medium',
  regulation_section_id TEXT,
  logic_json TEXT NOT NULL,
  citation_hint TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE(municipality_id, key)
);

CREATE TABLE IF NOT EXISTS review_runs (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued',
  trigger TEXT NOT NULL DEFAULT 'manual',
  model TEXT,
  provider TEXT,
  rule_set_version TEXT,
  documents_analyzed INTEGER NOT NULL DEFAULT 0,
  checks_performed INTEGER NOT NULL DEFAULT 0,
  checks_skipped_json TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  finished_at TEXT,
  error TEXT,
  created_by TEXT,
  inputs_hash TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_runs_permit ON review_runs(permit_id, created_at);

-- Stored application-completeness evaluations. A row is keyed by the permit and
-- the deterministic fingerprint of the configuration plus submission snapshot,
-- so repeating an unchanged check returns the original result instead of
-- writing a duplicate. The report is a recommendation for a person, never a
-- permit decision.
CREATE TABLE IF NOT EXISTS completeness_checks (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  permit_type_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  requirements_evaluated INTEGER NOT NULL DEFAULT 0,
  missing_fields INTEGER NOT NULL DEFAULT 0,
  missing_documents INTEGER NOT NULL DEFAULT 0,
  inconsistencies INTEGER NOT NULL DEFAULT 0,
  fingerprint TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(permit_id, fingerprint)
);
CREATE INDEX IF NOT EXISTS idx_completeness_permit ON completeness_checks(permit_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_completeness_muni ON completeness_checks(municipality_id, created_at DESC);

CREATE TABLE IF NOT EXISTS findings (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  review_run_id TEXT,
  requirement_key TEXT,
  category TEXT NOT NULL DEFAULT 'zoning',
  title TEXT NOT NULL,
  explanation TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium',
  outcome TEXT NOT NULL DEFAULT 'potential_noncompliance',
  regulation_id TEXT,
  regulation_section_id TEXT,
  cited_text TEXT,
  evidence_document_id TEXT,
  evidence_version_id TEXT,
  evidence_page INTEGER,
  evidence_excerpt TEXT,
  bbox_json TEXT,
  extracted_values_json TEXT,
  expected_values_json TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  rule_key TEXT,
  ai_model TEXT,
  confidence_label TEXT,
  uncertainty_json TEXT,
  reviewer_id TEXT,
  reviewer_disposition TEXT NOT NULL DEFAULT 'pending',
  reviewer_reasoning TEXT,
  decided_at TEXT,
  resolved_at TEXT,
  superseded_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_findings_permit ON findings(permit_id, reviewer_disposition);
CREATE INDEX IF NOT EXISTS idx_findings_run ON findings(review_run_id);

CREATE TABLE IF NOT EXISTS finding_evidence (
  id TEXT PRIMARY KEY,
  finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  document_version_id TEXT NOT NULL,
  page_no INTEGER NOT NULL,
  excerpt TEXT,
  bbox_json TEXT,
  kind TEXT NOT NULL DEFAULT 'text',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assessment_records (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  review_run_id TEXT,
  rule_key TEXT NOT NULL,
  rule_version INTEGER NOT NULL,
  regulation_section_id TEXT,
  assessment_hash TEXT NOT NULL,
  content_json TEXT NOT NULL,
  validation_status TEXT NOT NULL,
  validation_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(finding_id)
);
CREATE INDEX IF NOT EXISTS idx_assessments_permit ON assessment_records(permit_id, created_at);
CREATE INDEX IF NOT EXISTS idx_assessments_run ON assessment_records(review_run_id);

CREATE TABLE IF NOT EXISTS reviewer_decisions (
  id TEXT PRIMARY KEY,
  finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  reviewer_id TEXT NOT NULL,
  disposition TEXT NOT NULL,
  reasoning TEXT,
  previous_values_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS correction_notices (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  notice_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  summary TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  due_at TEXT,
  applicant_response_at TEXT,
  resolved_at TEXT,
  UNIQUE(municipality_id, notice_number)
);
CREATE INDEX IF NOT EXISTS idx_notices_permit ON correction_notices(permit_id);

CREATE TABLE IF NOT EXISTS correction_items (
  id TEXT PRIMARY KEY,
  notice_id TEXT NOT NULL REFERENCES correction_notices(id) ON DELETE CASCADE,
  finding_id TEXT,
  department_id TEXT,
  description TEXT NOT NULL,
  required_action TEXT,
  document_category TEXT,
  severity TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open',
  resolution_note TEXT,
  resolved_by TEXT,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS correction_responses (
  id TEXT PRIMARY KEY,
  notice_id TEXT NOT NULL REFERENCES correction_notices(id) ON DELETE CASCADE,
  applicant_user_id TEXT,
  message TEXT NOT NULL,
  document_version_ids_json TEXT,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted'
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  author_user_id TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'applicant',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_permit ON messages(permit_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  municipality_id TEXT,
  kind TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS inspections (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT NOT NULL REFERENCES permits(id) ON DELETE CASCADE,
  inspection_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  requested_by TEXT,
  scheduled_for TEXT,
  inspector_id TEXT,
  notes TEXT,
  result TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  reinspection_of TEXT
);
CREATE INDEX IF NOT EXISTS idx_inspections_permit ON inspections(permit_id);
CREATE INDEX IF NOT EXISTS idx_inspections_muni ON inspections(municipality_id, status);

CREATE TABLE IF NOT EXISTS inspection_results (
  id TEXT PRIMARY KEY,
  inspection_id TEXT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  result TEXT NOT NULL,
  notes TEXT NOT NULL,
  checklist_json TEXT,
  photos_json TEXT,
  recorded_by TEXT,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workflow_definitions (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  current_version_id TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workflows_muni ON workflow_definitions(municipality_id);

CREATE TABLE IF NOT EXISTS workflow_versions (
  id TEXT PRIMARY KEY,
  definition_id TEXT NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  graph_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  validation_json TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  published_at TEXT,
  UNIQUE(definition_id, version_no)
);

CREATE TABLE IF NOT EXISTS workflow_executions (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  workflow_version_id TEXT NOT NULL,
  permit_id TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  log_json TEXT,
  error TEXT,
  actor_user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_executions_permit ON workflow_executions(permit_id);

CREATE TABLE IF NOT EXISTS agent_configurations (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  agent_key TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  model TEXT,
  timeout_ms INTEGER NOT NULL DEFAULT 60000,
  max_cost_cents INTEGER NOT NULL DEFAULT 10,
  version INTEGER NOT NULL DEFAULT 1,
  config_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  UNIQUE(municipality_id, agent_key)
);

CREATE TABLE IF NOT EXISTS agent_executions (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  review_run_id TEXT,
  agent_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'succeeded',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  input_json TEXT,
  output_json TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_agent_exec_run ON agent_executions(review_run_id);

CREATE TABLE IF NOT EXISTS integration_connections (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  config_json TEXT NOT NULL DEFAULT '{}',
  credential_ref TEXT,
  last_sync_at TEXT,
  health TEXT NOT NULL DEFAULT 'unknown',
  created_at TEXT NOT NULL,
  UNIQUE(municipality_id, provider)
);

CREATE TABLE IF NOT EXISTS integration_sync_jobs (
  id TEXT PRIMARY KEY,
  integration_id TEXT NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
  direction TEXT NOT NULL DEFAULT 'pull',
  status TEXT NOT NULL DEFAULT 'queued',
  started_at TEXT,
  finished_at TEXT,
  stats_json TEXT,
  error TEXT,
  idempotency_key TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  municipality_id TEXT,
  actor_user_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata_json TEXT,
  ip TEXT,
  user_agent TEXT,
  request_id TEXT,
  created_at TEXT NOT NULL,
  prev_hash TEXT,
  hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_muni ON audit_events(municipality_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS evaluation_datasets (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'permit_review',
  description TEXT,
  is_held_out INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluation_cases (
  id TEXT PRIMARY KEY,
  dataset_id TEXT NOT NULL REFERENCES evaluation_datasets(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  payload_json TEXT NOT NULL,
  expected_json TEXT NOT NULL,
  split TEXT NOT NULL DEFAULT 'dev',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluation_runs (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  dataset_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running',
  agent_key TEXT NOT NULL,
  model TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  metrics_json TEXT,
  notes TEXT,
  created_by TEXT
);

CREATE TABLE IF NOT EXISTS evaluation_results (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES evaluation_runs(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  outcome_json TEXT,
  latency_ms INTEGER,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  error TEXT
);

CREATE TABLE IF NOT EXISTS feature_flags (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  default_enabled INTEGER NOT NULL DEFAULT 0,
  enabled_org_ids_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  municipality_id TEXT,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after TEXT NOT NULL,
  locked_at TEXT,
  locked_by TEXT,
  idempotency_key TEXT UNIQUE,
  last_error TEXT,
  progress INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, run_after);

CREATE TABLE IF NOT EXISTS saved_views (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  municipality_id TEXT,
  page TEXT NOT NULL,
  name TEXT NOT NULL,
  query_json TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, page, name)
);

CREATE TABLE IF NOT EXISTS demo_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  organization TEXT NOT NULL,
  role TEXT,
  municipality_size TEXT,
  message TEXT,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_access_grants (
  id TEXT PRIMARY KEY,
  platform_user_id TEXT NOT NULL,
  municipality_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  granted_by TEXT,
  approved_by TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  last_used_at TEXT
);

CREATE TABLE IF NOT EXISTS legal_holds (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL,
  released_at TEXT
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  permit_id TEXT,
  purpose TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_muni ON ai_usage(municipality_id, created_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY,
  json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  municipality_id TEXT NOT NULL,
  reference TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT,
  latitude REAL,
  longitude REAL,
  status TEXT NOT NULL DEFAULT 'submitted',
  priority TEXT NOT NULL DEFAULT 'normal',
  department_id TEXT,
  assigned_to TEXT,
  reporter_name TEXT,
  reporter_email TEXT,
  reporter_phone TEXT,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  ai_category TEXT,
  ai_confidence_label TEXT,
  ai_summary TEXT,
  duplicate_of TEXT,
  resolution_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  closed_at TEXT,
  deleted_at TEXT,
  UNIQUE(municipality_id, reference)
);
CREATE INDEX IF NOT EXISTS idx_service_requests_muni_status ON service_requests(municipality_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_service_requests_dept ON service_requests(municipality_id, department_id, status);
CREATE INDEX IF NOT EXISTS idx_service_requests_duplicate ON service_requests(municipality_id, category, address_line1);

CREATE TABLE IF NOT EXISTS service_request_events (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  actor_user_id TEXT,
  actor_label TEXT,
  kind TEXT NOT NULL DEFAULT 'note',
  visibility TEXT NOT NULL DEFAULT 'internal',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_service_request_events_request ON service_request_events(request_id, created_at);

CREATE TABLE IF NOT EXISTS tenant_settings (
  municipality_id TEXT PRIMARY KEY,
  ai_external_processing INTEGER NOT NULL DEFAULT 0,
  ai_provider TEXT NOT NULL DEFAULT 'local',
  retention_years INTEGER NOT NULL DEFAULT 7,
  legal_hold INTEGER NOT NULL DEFAULT 0,
  public_portal_enabled INTEGER NOT NULL DEFAULT 1,
  require_human_approval INTEGER NOT NULL DEFAULT 1,
  notification_email INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
`;
