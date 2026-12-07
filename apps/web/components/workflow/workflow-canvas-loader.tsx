"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@civiclayer/ui";

/**
 * React Flow measures the DOM and therefore must not render during SSR.
 * The editor is loaded on the client only; the rest of the page is server
 * rendered, so the route still streams immediately.
 */
export const WorkflowCanvas = dynamic(() => import("./workflow-canvas").then((module) => module.WorkflowCanvas), {
  ssr: false,
  loading: () => (
    <div className="space-y-3" aria-busy="true" aria-label="Loading workflow editor">
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-8 w-72" />
      </div>
      <div className="grid gap-3 xl:grid-cols-[240px_minmax(0,1fr)_320px]">
        <Skeleton className="hidden h-[520px] xl:block" />
        <Skeleton className="h-[420px] xl:h-[520px]" />
        <Skeleton className="hidden h-[520px] xl:block" />
      </div>
    </div>
  ),
});
