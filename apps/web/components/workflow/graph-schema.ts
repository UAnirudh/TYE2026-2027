import { z } from "zod";
import { WORKFLOW_NODE_TYPES } from "@civiclayer/workflow-engine";

const positionSchema = z.object({
  x: z.number().finite().min(-100_000).max(100_000),
  y: z.number().finite().min(-100_000).max(100_000),
});

export const workflowGraphSchema = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        type: z.enum(WORKFLOW_NODE_TYPES),
        label: z.string().min(1).max(120),
        position: positionSchema,
        config: z.record(z.unknown()),
      }),
    )
    .max(80),
  edges: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        source: z.string().min(1).max(80),
        target: z.string().min(1).max(80),
        label: z.string().max(40).optional(),
      }),
    )
    .max(160),
});

export type WorkflowGraphInput = z.infer<typeof workflowGraphSchema>;
