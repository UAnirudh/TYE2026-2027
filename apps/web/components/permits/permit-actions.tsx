"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Loader2, ShieldCheck, UserPlus } from "lucide-react";
import { TRANSITIONS, type TransitionDefinition } from "@civiclayer/contracts";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Field,
  Textarea,
} from "@civiclayer/ui";

interface PermitActionsProps {
  permitId: string;
  status: string;
  role: string;
  reviewerId: string | null;
  currentUserId: string;
  pendingFindings: number;
  confirmedFindings: number;
  hasDocuments: boolean;
  openCorrections: number;
}

export function PermitActions({
  permitId,
  status,
  role,
  reviewerId,
  currentUserId,
  pendingFindings,
  confirmedFindings,
  hasDocuments,
  openCorrections,
}: PermitActionsProps) {
  const router = useRouter();
  const [pending, setPending] = React.useState<TransitionDefinition | null>(null);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [assigning, setAssigning] = React.useState(false);

  const options = TRANSITIONS.filter(
    (transition) => transition.from.includes(status as never) && transition.roles.includes(role),
  );

  async function apply(transition: TransitionDefinition, why?: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ trigger: transition.trigger, reason: why }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The transition failed.");
        return;
      }
      setPending(null);
      setReason("");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function assignToMe() {
    setAssigning(true);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/assign`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reviewerId: currentUserId, note: "Self-assigned from the permit workspace." }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) setError(data.error?.message ?? "Assignment failed.");
      else router.refresh();
    } finally {
      setAssigning(false);
    }
  }

  const blocked = (transition: TransitionDefinition): string | null => {
    if (transition.trigger === "official.approve" && pendingFindings > 0) {
      return `${pendingFindings} finding(s) still need a disposition.`;
    }
    if (transition.trigger === "official.approve" && openCorrections > 0) {
      return `${openCorrections} correction item(s) remain open.`;
    }
    if (transition.trigger === "staff.request_corrections" && confirmedFindings === 0) {
      return "Confirm at least one finding first.";
    }
    if (transition.trigger === "staff.accept" && !hasDocuments) {
      return "No documents are attached yet.";
    }
    return null;
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="primary" disabled={busy || assigning}>
            {busy || assigning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ShieldCheck className="h-4 w-4" aria-hidden />}
            Actions <ChevronDown className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Lifecycle actions</DropdownMenuLabel>
          {options.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-ink-subtle">No transitions are available for your role at this stage.</p>
          ) : (
            options.map((transition) => {
              const reason = blocked(transition);
              return (
                <DropdownMenuItem
                  key={transition.trigger}
                  disabled={Boolean(reason)}
                  title={reason ?? transition.description}
                  onSelect={() => {
                    setError(null);
                    if (transition.requiresReason || transition.legalDecision) {
                      setReason("");
                      setPending(transition);
                    } else {
                      void apply(transition);
                    }
                  }}
                >
                  <span className="flex-1">{transition.label}</span>
                  {transition.legalDecision ? <span className="text-2xs text-ink-subtle">decision</span> : null}
                </DropdownMenuItem>
              );
            })
          )}
          {!reviewerId && ["permit_technician", "municipality_admin", "department_manager"].includes(role) ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void assignToMe()}>
                <UserPlus className="h-3.5 w-3.5" aria-hidden /> Assign to me
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={Boolean(pending)} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent size="sm">
          {pending ? (
            <>
              <DialogHeader>
                <DialogTitle>{pending.label}</DialogTitle>
                <DialogDescription>{pending.description}</DialogDescription>
              </DialogHeader>
              {pending.legalDecision ? (
                <p className="mb-3 rounded-md border border-warning/20 bg-warning-soft px-3 py-2 text-xs text-warning">
                  This is a legally significant decision. It is recorded against your account in the audit trail. AI cannot
                  perform this action.
                </p>
              ) : null}
              <Field label={pending.requiresReason ? "Reason (required)" : "Reason (optional)"} htmlFor="transition-reason">
                <Textarea
                  id="transition-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  placeholder="Record the basis for this action…"
                />
              </Field>
              {error ? (
                <p role="alert" className="mt-2 rounded border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setPending(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button
                  variant={pending.legalDecision ? "primary" : "secondary"}
                  loading={busy}
                  disabled={pending.requiresReason && reason.trim().length < 5}
                  onClick={() => void apply(pending, reason)}
                >
                  Confirm {pending.label.toLowerCase()}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
