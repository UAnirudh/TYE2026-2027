// This module is imported by client components, so it must stay free of
// server-only runtime dependencies. Permission filtering happens on the server
// (lib/staff-nav.ts) before the nav is passed down.
import type { Permission } from "@civiclayer/auth";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  permission?: Permission;
  badge?: "findings" | "inbox";
  disabled?: boolean;
  hint?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const STAFF_NAV: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/staff/dashboard", icon: "layout-dashboard" },
      { label: "My work", href: "/staff/my-work", icon: "check-square" },
      { label: "Permits", href: "/staff/permits", icon: "file-text", permission: "permit.read.all" },
      { label: "AI review", href: "/staff/review", icon: "sparkles", permission: "finding.read", badge: "findings" },
      { label: "Inspections", href: "/staff/inspections", icon: "clipboard-check", permission: "inspection.read" },
      { label: "311 requests", href: "/staff/requests", icon: "megaphone", permission: "service_request.read" },
      { label: "Applicants", href: "/staff/applicants", icon: "users" },
      { label: "Inbox", href: "/staff/inbox", icon: "inbox", badge: "inbox" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { label: "Knowledge base", href: "/staff/knowledge", icon: "book-open" },
      { label: "Workflow builder", href: "/staff/workflows", icon: "git-branch", permission: "workflow.read" },
      { label: "Analytics", href: "/staff/analytics", icon: "bar-chart-3", permission: "analytics.read" },
      { label: "AI agents", href: "/staff/agents", icon: "bot" },
      { label: "Evaluation center", href: "/staff/evaluations", icon: "flask-conical", permission: "evaluation.read" },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Departments", href: "/staff/departments", icon: "building-2", permission: "settings.manage" },
      { label: "Permit types", href: "/staff/permit-types", icon: "layers", permission: "settings.manage" },
      { label: "Forms", href: "/staff/forms", icon: "list-checks", permission: "settings.manage" },
      { label: "Regulations", href: "/staff/regulations", icon: "scale", permission: "regulation.manage" },
      { label: "Jurisdictions", href: "/staff/jurisdictions", icon: "map", permission: "regulation.manage" },
      { label: "Integrations", href: "/staff/integrations", icon: "plug", permission: "integrations.manage" },
      { label: "Audit log", href: "/staff/audit", icon: "scroll-text", permission: "audit.read" },
      { label: "Settings", href: "/staff/settings", icon: "settings", permission: "settings.manage" },
    ],
  },
];

export const PORTAL_NAV: NavItem[] = [
  { label: "Overview", href: "/portal/dashboard", icon: "home" },
  { label: "Start an application", href: "/portal/apply", icon: "plus-circle" },
  { label: "My applications", href: "/portal/applications", icon: "file-text" },
  { label: "Inspections", href: "/portal/inspections", icon: "clipboard-check" },
  { label: "Messages", href: "/portal/messages", icon: "message-square" },
  { label: "Profile", href: "/portal/profile", icon: "user" },
];

export const BREADCRUMB_LABELS: Record<string, string> = {
  staff: "Workspace",
  portal: "Portal",
  platform: "Platform",
  dashboard: "Overview",
  permits: "Permits",
  review: "AI review",
  inspections: "Inspections",
  applicants: "Applicants",
  inbox: "Inbox",
  knowledge: "Knowledge base",
  workflows: "Workflow builder",
  analytics: "Analytics",
  agents: "AI agents",
  evaluations: "Evaluation center",
  departments: "Departments",
  "permit-types": "Permit types",
  forms: "Forms",
  regulations: "Regulations",
  jurisdictions: "Jurisdictions",
  integrations: "Integrations",
  audit: "Audit log",
  settings: "Settings",
  "my-work": "My work",
  applications: "Applications",
  apply: "New application",
  corrections: "Corrections",
  messages: "Messages",
  profile: "Profile",
  documents: "Documents",
  new: "New",
};

export function roleLabel(role: string): string {
  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
