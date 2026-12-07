import { Badge } from "@civiclayer/ui";
import { SERVICE_REQUEST_STATUS_LABELS, type ServiceRequestStatus } from "@/lib/service-request-catalog";

const TONES: Record<string, "neutral" | "info" | "warning" | "success" | "danger" | "brand"> = {
  submitted: "info",
  triaged: "brand",
  assigned: "brand",
  in_progress: "warning",
  resolved: "success",
  closed: "success",
  rejected: "danger",
};

const PRIORITY_TONES: Record<string, "neutral" | "info" | "warning" | "danger"> = {
  low: "neutral",
  normal: "info",
  high: "warning",
  urgent: "danger",
};

export function RequestStatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={TONES[status] ?? "neutral"} dot>
      {SERVICE_REQUEST_STATUS_LABELS[status as ServiceRequestStatus] ?? status}
    </Badge>
  );
}

export function RequestPriorityBadge({ priority }: { priority: string }) {
  return (
    <Badge tone={PRIORITY_TONES[priority] ?? "neutral"} size="sm" className="capitalize">
      {priority}
    </Badge>
  );
}
