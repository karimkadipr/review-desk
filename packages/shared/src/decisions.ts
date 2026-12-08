import { z } from "zod";
import { runActivityEventSchema } from "./runActivity";
import { branchComparisonSchema } from "./settings";

export const decisionRiskSchema = z.enum(["low", "medium", "high"]);

export const decisionSourceSchema = z.enum(["log", "transcript", "inferred"]);

// What a decision left in the code, so the reviewer sees the table or query itself, not just a description of it.
export const producedArtifactKindSchema = z.enum([
  "table",
  "migration",
  "query",
  "endpoint",
  "function",
  "component",
  "type",
  "config",
  "job",
  "other",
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

export const producedArtifactAnswerSchema = z.object({
  kind: producedArtifactKindSchema.catch("other"),
  name: z.string().min(1),
  path: z.string(),
  // Copied from the file; "" when there is nothing short worth showing.
  snippet: z.string(),
});

export const decisionAnswerSchema = z.object({
  id: z.string().min(1),
  title: z
    .string()
    .min(1)
    .refine(hasAtMostWords(14), "title must be at most 10 words"),
  // The feature or part of the work the decision belongs to; decisions are grouped by it.
  area: z.string().min(1),
  // What had to be solved, as a short story: "We needed to store invoices with several lines each."
  situation: z.string(),
  chosen: z
    .string()
    .min(1)
    .refine(hasAtMostWords(40), "chosen must be at most 30 words"),
  alternatives: z
    .array(z.object({ option: z.string(), whyRejected: z.string() }))
    .max(3),
  reason: z
    .string()
    .refine(hasAtMostWords(80), "reason must be at most 60 words"),
  produced: z.array(producedArtifactAnswerSchema).max(4).default([]),
  files: z.array(z.string()),
  risk: decisionRiskSchema,
  source: decisionSourceSchema,
  evidence: z.string(),
});

export const decisionsAnswerSchema = z.object({
  decisions: z.array(decisionAnswerSchema),
});

export const producedArtifactSchema = producedArtifactAnswerSchema.extend({
  // Whether the snippet was found in the file or in its diff: an unverified one is shown with a warning.
  isSnippetVerified: z.boolean(),
});

// The server adds when the decision was made (from the log line or the transcript message holding the evidence)
// and whether the evidence was found in the sources, so the UI never presents an unbacked quote as fact.
export const decisionSchema = decisionAnswerSchema.extend({
  produced: z.array(producedArtifactSchema),
  timestamp: z.string().nullable(),
  isEvidenceVerified: z.boolean(),
});

export const decisionSourceSummarySchema = z.object({
  decisionLogPath: z.string(),
  logEntryCount: z.number().int().nonnegative(),
  invalidLogLineCount: z.number().int().nonnegative(),
  transcriptSessionCount: z.number().int().nonnegative(),
  transcriptMessageCount: z.number().int().nonnegative(),
  // Since when transcript messages were read: when the branch left its base branch, or null without one.
  transcriptMessagesSince: z.string().nullable(),
  commitCount: z.number().int().nonnegative(),
  sentFileCount: z.number().int().nonnegative(),
  // Inferring from the diff is the fallback: it is off when the decision log has entries.
  isInferringFromDiff: z.boolean(),
});

export const decisionsRunResponseSchema = z.object({
  decisions: z.array(decisionSchema),
  branchComparison: branchComparisonSchema,
  sourceSummary: decisionSourceSummarySchema,
  // Decisions the server removed: a "log" decision with no matching log line, or an inferred one when the log exists.
  droppedDecisionCount: z.number().int().nonnegative(),
  isFromCache: z.boolean(),
  // False when the branch has changed since this run: the result is the last one made, shown until a new run.
  isCurrent: z.boolean(),
  generatedAt: z.string(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// GET /api/decisions: the stored result, null before the first run.
export const storedDecisionsResponseSchema = z.object({ decisionsRun: decisionsRunResponseSchema.nullable() });

// Streamed as server-sent events by POST /api/decisions. It is one Claude call, so there is no partial result.
export const decisionsRunEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("started"),
    sourceSummary: decisionSourceSummarySchema,
  }),
  runActivityEventSchema,
  z.object({
    type: z.literal("completed"),
    decisionsRun: decisionsRunResponseSchema,
  }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type DecisionRisk = z.infer<typeof decisionRiskSchema>;
export type DecisionSource = z.infer<typeof decisionSourceSchema>;
export type ProducedArtifactKind = z.infer<typeof producedArtifactKindSchema>;
export type ProducedArtifact = z.infer<typeof producedArtifactSchema>;
export type DecisionLogEntry = z.infer<typeof decisionLogEntrySchema>;
export type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;
export type DecisionsAnswer = z.infer<typeof decisionsAnswerSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type DecisionSourceSummary = z.infer<typeof decisionSourceSummarySchema>;
export type DecisionsRunResponse = z.infer<typeof decisionsRunResponseSchema>;
export type DecisionsRunEvent = z.infer<typeof decisionsRunEventSchema>;
