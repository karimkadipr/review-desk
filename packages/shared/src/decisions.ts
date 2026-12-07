import { z } from "zod";

export const decisionRiskSchema = z.enum(["low", "medium", "high"]);

export const decisionSourceSchema = z.enum(["log", "transcript", "inferred"]);

export const decisionEdgeTypeSchema = z.enum([
  "depends_on",
  "led_to",
  "conflicts_with",
]);

// One line of the target repository's .ai/decisions.jsonl, as the coding agent is asked to write it.
// Lenient on purpose: agents write these by hand, so only id, title and chosen are required.
export const decisionLogEntrySchema = z.object({
  id: z.union([z.string().min(1), z.number()]).transform(String),
  title: z.string().min(1),
  question: z.string().default(""),
  chosen: z.string().min(1),
  alternatives: z
    .array(
      z.union([z.string(), z.object({ option: z.string() }).passthrough()]),
    )
    .default([])
    .transform((alternatives) =>
      alternatives.map((alternative) =>
        typeof alternative === "string" ? alternative : alternative.option,
      ),
    ),
  reason: z.string().default(""),
  files: z.array(z.string()).default([]),
  risk: decisionRiskSchema.catch("medium"),
  timestamp: z.string().optional(),
});

// Word limits are strict in the prompt; the schema allows a little slack so one long label doesn't fail the whole run.
function hasAtMostWords(maximumWordCount: number) {
  return (text: string) =>
    text.trim().split(/\s+/).filter(Boolean).length <= maximumWordCount;
}

export const decisionAnswerSchema = z.object({
  id: z.string().min(1),
  title: z
    .string()
    .min(1)
    .refine(hasAtMostWords(9), "title must be at most 6 words"),
  question: z.string(),
  chosen: z
    .string()
    .min(1)
    .refine(hasAtMostWords(15), "chosen must be at most 10 words"),
  alternatives: z
    .array(z.object({ option: z.string(), whyRejected: z.string() }))
    .max(3),
  reason: z
    .string()
    .refine(hasAtMostWords(45), "reason must be at most 30 words"),
  files: z.array(z.string()),
  area: z.string().min(1),
  risk: decisionRiskSchema,
  source: decisionSourceSchema,
  evidence: z.string(),
});

export const decisionEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  type: decisionEdgeTypeSchema,
});

export const decisionsAnswerSchema = z.object({
  decisions: z.array(decisionAnswerSchema),
  edges: z.array(decisionEdgeSchema),
});

// The server adds when the decision was made (from the log line or the transcript message holding the evidence)
// and whether the evidence was found in the sources, so the UI never presents an unbacked quote as fact.
export const decisionSchema = decisionAnswerSchema.extend({
  timestamp: z.string().nullable(),
  isEvidenceVerified: z.boolean(),
});

export const decisionSourceSummarySchema = z.object({
  decisionLogPath: z.string(),
  logEntryCount: z.number().int().nonnegative(),
  invalidLogLineCount: z.number().int().nonnegative(),
  transcriptSessionCount: z.number().int().nonnegative(),
  transcriptMessageCount: z.number().int().nonnegative(),
  // Since when transcript messages were read: the last commit's time, or null before the first commit.
  transcriptMessagesSince: z.string().nullable(),
  sentFileCount: z.number().int().nonnegative(),
  // Inferring from the diff is the fallback: it is off when the decision log has entries.
  isInferringFromDiff: z.boolean(),
});

export const decisionsRunResponseSchema = z.object({
  decisions: z.array(decisionSchema),
  edges: z.array(decisionEdgeSchema),
  sourceSummary: decisionSourceSummarySchema,
  // Decisions the server removed: a "log" decision with no matching log line, or an inferred one when the log exists.
  droppedDecisionCount: z.number().int().nonnegative(),
  isFromCache: z.boolean(),
  diffHashByPath: z.record(z.string(), z.string().nullable()),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// Streamed as server-sent events by POST /api/decisions. It is one Claude call, so there is no partial result.
export const decisionsRunEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("started"),
    sourceSummary: decisionSourceSummarySchema,
  }),
  z.object({
    type: z.literal("completed"),
    decisionsRun: decisionsRunResponseSchema,
  }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type DecisionRisk = z.infer<typeof decisionRiskSchema>;
export type DecisionSource = z.infer<typeof decisionSourceSchema>;
export type DecisionEdgeType = z.infer<typeof decisionEdgeTypeSchema>;
export type DecisionLogEntry = z.infer<typeof decisionLogEntrySchema>;
export type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;
export type DecisionsAnswer = z.infer<typeof decisionsAnswerSchema>;
export type DecisionEdge = z.infer<typeof decisionEdgeSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type DecisionSourceSummary = z.infer<typeof decisionSourceSummarySchema>;
export type DecisionsRunResponse = z.infer<typeof decisionsRunResponseSchema>;
export type DecisionsRunEvent = z.infer<typeof decisionsRunEventSchema>;
