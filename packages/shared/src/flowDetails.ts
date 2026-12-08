import { z } from "zod";
import { runActivityEventSchema } from "./runActivity";

// What a step does to get its work done: a function it calls, a query, a command, a request to another service.
export const flowCallKindSchema = z.enum(["function", "query", "command", "http", "event", "other"]);

export const flowStepValueSchema = z.object({
  name: z.string(),
  // The type as the code writes it ("string", "Risk[]", "{ id: number }"); "" when the code doesn't say.
  type: z.string(),
  description: z.string(),
});

export const flowStepCallSchema = z.object({
  kind: flowCallKindSchema.catch("other"),
  // What is called: "getRiskById", "UpdateRiskCommand", "POST /api/risks".
  name: z.string().min(1),
  description: z.string(),
  // The call, query or command copied from the file; "" when nothing short fits.
  code: z.string(),
});

// One step of a flow in depth: the function that runs it, what goes in, what it calls, what comes out.
export const flowStepDetailAnswerSchema = z.object({
  // The function, component, handler or query this step runs in, as the code names it; "" when there is none.
  symbol: z.string(),
  inputs: z.array(flowStepValueSchema).max(10),
  calls: z.array(flowStepCallSchema).max(8),
  output: flowStepValueSchema,
  sideEffects: z.array(z.string()).max(5),
  errors: z.array(z.string()).max(5),
  // What this step hands to the next one; "" for the last step.
  handsOver: z.string(),
});

export const flowDetailsAnswerSchema = z.object({
  // One per step of the flow, in the same order.
  steps: z.array(flowStepDetailAnswerSchema),
});

// The server checks each detail against the file: where the symbol is defined, and whether each call's code is there.
export const flowStepDetailSchema = flowStepDetailAnswerSchema.extend({
  // 1-based line of the symbol in the step's file; null when it wasn't found there.
  symbolLine: z.number().int().positive().nullable(),
  calls: z.array(flowStepCallSchema.extend({ isCodeVerified: z.boolean() })),
});

export const flowDetailsRunResponseSchema = z.object({
  flowId: z.string(),
  steps: z.array(flowStepDetailSchema),
  isFromCache: z.boolean(),
  // False when a file the flow passes through has changed since these details were made.
  isCurrent: z.boolean(),
  generatedAt: z.string(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// The details already made for the flows of the current Data flow run, by flow id. Never calls Claude.
export const storedFlowDetailsResponseSchema = z.object({
  flowDetailsByFlowId: z.record(z.string(), flowDetailsRunResponseSchema),
});

export const flowDetailsRunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), fileCount: z.number().int().nonnegative() }),
  runActivityEventSchema,
  z.object({ type: z.literal("completed"), flowDetailsRun: flowDetailsRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

// A whole file from the repository, for reading a step's code in place.
export const repositoryFileResponseSchema = z.object({
  path: z.string(),
  text: z.string(),
});

export type FlowCallKind = z.infer<typeof flowCallKindSchema>;
export type FlowStepValue = z.infer<typeof flowStepValueSchema>;
export type FlowDetailsAnswer = z.infer<typeof flowDetailsAnswerSchema>;
export type FlowStepDetail = z.infer<typeof flowStepDetailSchema>;
export type FlowDetailsRunResponse = z.infer<typeof flowDetailsRunResponseSchema>;
export type FlowDetailsRunEvent = z.infer<typeof flowDetailsRunEventSchema>;
export type RepositoryFileResponse = z.infer<typeof repositoryFileResponseSchema>;
