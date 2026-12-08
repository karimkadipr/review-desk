import { z } from "zod";
import { runActivityEventSchema } from "./runActivity";
import { branchComparisonSchema } from "./settings";

// Whether a part or step of the feature is new on the branch, changed by it, or existing code it plugs into.
export const branchChangeStatusSchema = z.enum(["new", "changed", "unchanged"]);

export const featurePartKindSchema = z.enum([
  "table",
  "query",
  "endpoint",
  "page",
  "component",
  "service",
  "job",
  "config",
  "other",
]);

export const flowStepLayerSchema = z.enum(["client", "api", "server", "database", "queue", "external", "other"]);

export const flowDirectionSchema = z.enum(["write", "read", "read-write", "background"]);

export const featurePartSchema = z.object({
  name: z.string().min(1),
  kind: featurePartKindSchema.catch("other"),
  description: z.string(),
  paths: z.array(z.string()),
  status: branchChangeStatusSchema.catch("changed"),
});

export const overviewAnswerSchema = z.object({
  // What the developer set out to build, in plain words.
  requirement: z.string(),
  // What was built and how the parts work together.
  summary: z.string(),
  parts: z.array(featurePartSchema).max(15),
  // Big-picture questions worth checking: not line-level nits.
  reviewFocus: z.array(z.string()).max(5),
});

export const flowStepAnswerSchema = z.object({
  layer: flowStepLayerSchema.catch("other"),
  title: z.string().min(1),
  detail: z.string(),
  // The command, query or call at this step, copied from the file; "" when none fits.
  code: z.string(),
  path: z.string(),
  status: branchChangeStatusSchema.catch("changed"),
});

export const dataFlowAnswerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  direction: flowDirectionSchema.catch("read-write"),
  // What starts it: "The user submits the risk form", "A nightly job".
  trigger: z.string(),
  summary: z.string(),
  steps: z.array(flowStepAnswerSchema).min(1).max(12),
});

export const bigPictureAnswerSchema = z.object({
  overview: overviewAnswerSchema,
  flows: z.array(dataFlowAnswerSchema).max(10),
});

// The server checks each step against Git: a step in a file the branch didn't touch is "unchanged", whatever Claude
// said, and its code counts as verified only when found in the file or its diff.
export const flowStepSchema = flowStepAnswerSchema.extend({ isCodeVerified: z.boolean() });

export const dataFlowSchema = dataFlowAnswerSchema.extend({ steps: z.array(flowStepSchema) });

export const bigPictureRunResponseSchema = z.object({
  overview: overviewAnswerSchema,
  flows: z.array(dataFlowSchema),
  branchComparison: branchComparisonSchema,
  isFromCache: z.boolean(),
  // False when the branch has changed since this run: the result is the last one made, shown until a new run.
  isCurrent: z.boolean(),
  generatedAt: z.string(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

export const storedBigPictureResponseSchema = z.object({ bigPictureRun: bigPictureRunResponseSchema.nullable() });

// Streamed by POST /api/big-picture. It is one long Claude call, so there is no partial result.
export const bigPictureRunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), changedFileCount: z.number().int().nonnegative(), commitCount: z.number().int().nonnegative() }),
  runActivityEventSchema,
  z.object({ type: z.literal("completed"), bigPictureRun: bigPictureRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type BranchChangeStatus = z.infer<typeof branchChangeStatusSchema>;
export type FeaturePartKind = z.infer<typeof featurePartKindSchema>;
export type FeaturePart = z.infer<typeof featurePartSchema>;
export type FlowStepLayer = z.infer<typeof flowStepLayerSchema>;
export type FlowDirection = z.infer<typeof flowDirectionSchema>;
export type OverviewAnswer = z.infer<typeof overviewAnswerSchema>;
export type BigPictureAnswer = z.infer<typeof bigPictureAnswerSchema>;
export type FlowStep = z.infer<typeof flowStepSchema>;
export type DataFlow = z.infer<typeof dataFlowSchema>;
export type BigPictureRunResponse = z.infer<typeof bigPictureRunResponseSchema>;
export type BigPictureRunEvent = z.infer<typeof bigPictureRunEventSchema>;
