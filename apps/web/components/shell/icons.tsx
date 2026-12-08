"use client";

import {
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CheckSquare,
  ClipboardCheck,
  FileText,
  FlaskConical,
  GitBranch,
  Home,
  Inbox,
  Layers,
  LayoutDashboard,
  ListChecks,
  Map,
  Megaphone,
  MessageSquare,
  Plug,
  PlusCircle,
  Scale,
  ScrollText,
  Settings,
  Sparkles,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  "check-square": CheckSquare,
  "file-text": FileText,
  sparkles: Sparkles,
  "clipboard-check": ClipboardCheck,
  users: Users,
  inbox: Inbox,
  "book-open": BookOpen,
  "git-branch": GitBranch,
  "bar-chart-3": BarChart3,
  bot: Bot,
  "flask-conical": FlaskConical,
  "building-2": Building2,
  layers: Layers,
  "list-checks": ListChecks,
  scale: Scale,
  map: Map,
  plug: Plug,
  "scroll-text": ScrollText,
  settings: Settings,
  home: Home,
  "plus-circle": PlusCircle,
  "message-square": MessageSquare,
  megaphone: Megaphone,
  user: User,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? FileText;
  return <Icon className={className} aria-hidden />;
}
