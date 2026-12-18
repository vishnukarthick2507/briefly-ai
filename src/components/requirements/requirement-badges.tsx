import { Badge } from "@/components/ui/badge";
import {
  APPROVAL_STATUS_META,
  REQUIREMENT_STATUS_META,
} from "@/lib/status";
import type { ApprovalStatus, RequirementStatus } from "@/types";

export function RequirementStatusBadge({
  status,
  size = "sm",
}: {
  status: RequirementStatus;
  size?: "sm" | "md";
}) {
  const meta = REQUIREMENT_STATUS_META[status];
  return (
    <Badge tone={meta.tone} dot size={size}>
      {meta.label}
    </Badge>
  );
}

export function ApprovalStatusBadge({
  status,
  size = "sm",
}: {
  status: ApprovalStatus;
  size?: "sm" | "md";
}) {
  const meta = APPROVAL_STATUS_META[status];
  return (
    <Badge tone={meta.tone} size={size}>
      {meta.label}
    </Badge>
  );
}
