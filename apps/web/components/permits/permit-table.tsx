"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Columns3,
  MoreHorizontal,
  Rows3,
  UserPlus,
} from "lucide-react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  StatusBadge,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  cn,
} from "@civiclayer/ui";
import { daysOpen, formatDate } from "@civiclayer/contracts";

export interface PermitTableRow {
  id: string;
  permit_number: string;
  address: string;
  city: string;
  applicant_name: string;
  type_name: string;
  department: string | null;
  status: string;
  reviewer: string | null;
  reviewer_id: string | null;
  submitted_at: string | null;
  target_review_at: string | null;
  pending_findings: number;
  last_activity: string;
  valuation_cents: number;
}

const LABELS: Record<string, string> = {
  permit_number: "Permit",
  address: "Project address",
  applicant_name: "Applicant",
  type_name: "Type",
  department: "Department",
  status: "Status",
  reviewer: "Reviewer",
  submitted_at: "Submitted",
  age: "Age",
  target_review_at: "Target",
  pending_findings: "Findings",
  last_activity: "Last activity",
};

export function PermitTable({ rows, canAssign }: { rows: PermitTableRow[]; canAssign: boolean }) {
  const router = useRouter();
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [selection, setSelection] = React.useState<Record<string, boolean>>({});
  const [density, setDensity] = React.useState<"comfortable" | "compact">("comfortable");
  const [visibility, setVisibility] = React.useState<VisibilityState>({
    type_name: true,
    department: true,
    last_activity: false,
  });
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const columns = React.useMemo<ColumnDef<PermitTableRow>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <input
            type="checkbox"
            aria-label="Select all rows on this page"
            checked={table.getIsAllRowsSelected()}
            onChange={table.getToggleAllRowsSelectedHandler()}
            className="h-3.5 w-3.5 rounded border-line-strong text-brand focus-visible:ring-2 focus-visible:ring-brand/40"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.permit_number}`}
            checked={row.getIsSelected()}
            onChange={row.getToggleSelectedHandler()}
            onClick={(event) => event.stopPropagation()}
            className="h-3.5 w-3.5 rounded border-line-strong text-brand focus-visible:ring-2 focus-visible:ring-brand/40"
          />
        ),
        enableSorting: false,
        size: 32,
      },
      {
        accessorKey: "permit_number",
        header: "Permit",
        cell: ({ row }) => (
          <div>
            <Link href={`/staff/permits/${row.original.id}`} className="font-medium text-brand hover:underline" onClick={(event) => event.stopPropagation()}>
              {row.original.permit_number}
            </Link>
            <p className="text-2xs text-ink-subtle">{row.original.applicant_name}</p>
          </div>
        ),
      },
      {
        accessorKey: "address",
        header: "Project address",
        cell: ({ row }) => (
          <div className="max-w-[220px]">
            <p className="truncate text-ink">{row.original.address}</p>
            <p className="text-2xs text-ink-subtle">{row.original.city}</p>
          </div>
        ),
      },
      { accessorKey: "type_name", header: "Type" },
      { accessorKey: "department", header: "Department", cell: ({ row }) => row.original.department ?? <span className="text-ink-subtle">Unrouted</span> },
      { accessorKey: "status", header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
      {
        accessorKey: "reviewer",
        header: "Reviewer",
        cell: ({ row }) => row.original.reviewer ?? <span className="text-ink-subtle">Unassigned</span>,
      },
      {
        accessorKey: "submitted_at",
        header: "Submitted",
        cell: ({ row }) => (row.original.submitted_at ? formatDate(row.original.submitted_at) : "—"),
      },
      {
        id: "age",
        header: "Age",
        accessorFn: (row) => (row.submitted_at ? daysOpen(row.submitted_at) : -1),
        cell: ({ getValue }) => {
          const value = getValue<number>();
          return value < 0 ? <span className="text-ink-subtle">—</span> : `${value}d`;
        },
      },
      {
        accessorKey: "target_review_at",
        header: "Target",
        cell: ({ row }) => {
          if (!row.original.target_review_at) return <span className="text-ink-subtle">Not set</span>;
          const overdue = new Date(row.original.target_review_at) < new Date();
          return <span className={overdue ? "font-medium text-danger" : ""}>{formatDate(row.original.target_review_at)}</span>;
        },
      },
      {
        accessorKey: "pending_findings",
        header: "Findings",
        cell: ({ row }) =>
          row.original.pending_findings > 0 ? (
            <Badge tone="warning" size="sm">{row.original.pending_findings}</Badge>
          ) : (
            <span className="text-ink-subtle">0</span>
          ),
      },
      {
        accessorKey: "last_activity",
        header: "Last activity",
        cell: ({ row }) => <span className="text-2xs text-ink-subtle">{formatDate(row.original.last_activity)}</span>,
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                onClick={(event) => event.stopPropagation()}
                className="rounded p-1 text-ink-subtle hover:bg-surface-2 hover:text-ink"
                aria-label={`Actions for ${row.original.permit_number}`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/staff/permits/${row.original.id}`}>Open application</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/staff/permits/${row.original.id}/review`}>Review workbench</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/staff/permits/${row.original.id}/compare`}>Compare revisions</Link>
              </DropdownMenuItem>
              {canAssign ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void bulkAssign([row.original.id])}>
                    <UserPlus className="h-3.5 w-3.5" aria-hidden /> Assign to me
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
        size: 36,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canAssign],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, rowSelection: selection, columnVisibility: visibility },
    onSortingChange: setSorting,
    onRowSelectionChange: setSelection,
    onColumnVisibilityChange: setVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => row.id,
  });

  async function bulkAssign(ids: string[]) {
    setBusy(true);
    setNotice(null);
    try {
      const results = await Promise.all(
        ids.map(async (id) => {
          const response = await fetch(`/api/v1/permits/${id}/assign`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reviewerId: null, note: "Bulk action from the permit list." }),
          });
          return response.ok;
        }),
      );
      setNotice(`${results.filter(Boolean).length} of ${ids.length} application(s) updated.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const selectedIds = Object.keys(selection).filter((id) => selection[id]);
  const visibleColumns = table.getAllLeafColumns().filter((column) => column.id !== "select" && column.id !== "actions");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-ink-subtle">
          <span>{rows.length} on this page</span>
          {selectedIds.length > 0 ? <span className="text-ink">{selectedIds.length} selected</span> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDensity((value) => (value === "comfortable" ? "compact" : "comfortable"))}
            className="inline-flex h-7 items-center gap-1 rounded-btn border border-line bg-surface px-2 text-2xs text-ink-muted hover:text-ink"
            aria-pressed={density === "compact"}
          >
            <Rows3 className="h-3.5 w-3.5" aria-hidden /> {density === "compact" ? "Compact" : "Comfortable"}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex h-7 items-center gap-1 rounded-btn border border-line bg-surface px-2 text-2xs text-ink-muted hover:text-ink"
              >
                <Columns3 className="h-3.5 w-3.5" aria-hidden /> Columns <ChevronDown className="h-3 w-3" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
              {visibleColumns.map((column) => (
                <label key={column.id} className="flex cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-xs hover:bg-surface-2">
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    onChange={column.getToggleVisibilityHandler()}
                    className="h-3.5 w-3.5 rounded border-line-strong text-brand"
                  />
                  {LABELS[column.id] ?? column.id.replace(/_/g, " ")}
                </label>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {selectedIds.length > 0 && canAssign ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-brand/15 bg-brand-soft px-3 py-2 text-xs">
          <span className="font-medium text-brand">{selectedIds.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => void bulkAssign(selectedIds)} loading={busy}>
            <UserPlus className="h-3.5 w-3.5" aria-hidden /> Unassign selected
          </Button>
          <button type="button" onClick={() => setSelection({})} className="text-2xs text-brand hover:underline">
            Clear selection
          </button>
        </div>
      ) : null}
      {notice ? <p role="status" className="border-b border-line bg-success-soft px-3 py-1.5 text-2xs text-success">{notice}</p> : null}

      <TableWrap>
        <Table>
          <THead>
            {table.getHeaderGroups().map((headerGroup) => (
              <TR key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TH key={header.id} style={{ width: header.getSize() }} className="sticky top-0 z-10 bg-surface-2/95 backdrop-blur">
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 hover:text-ink"
                        aria-label={`Sort by ${LABELS[header.column.id] ?? header.column.id}`}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        <span aria-hidden className="text-[9px]">
                          {header.column.getIsSorted() === "asc" ? "▲" : header.column.getIsSorted() === "desc" ? "▼" : ""}
                        </span>
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TH>
                ))}
              </TR>
            ))}
          </THead>
          <TBody>
            {table.getRowModel().rows.map((row) => (
              <TR
                key={row.id}
                className={cn("cursor-pointer", row.getIsSelected() && "bg-brand-soft/40")}
                onClick={() => router.push(`/staff/permits/${row.original.id}`)}
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter") router.push(`/staff/permits/${row.original.id}`);
                }}
              >
                {row.getVisibleCells().map((cell) => (
                  <TD key={cell.id} className={cn("text-xs", density === "compact" && "py-1.5")}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </TableWrap>
    </div>
  );
}
