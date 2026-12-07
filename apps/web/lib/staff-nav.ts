import "server-only";
import { can } from "@civiclayer/auth";
import type { SessionContext } from "./auth";
import { STAFF_NAV, type NavGroup } from "@/components/shell/nav";

/** Filter the staff navigation down to what this role may actually open. */
export function visibleStaffNav(session: SessionContext): NavGroup[] {
  return STAFF_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || can(session.role, item.permission)),
  })).filter((group) => group.items.length > 0);
}
