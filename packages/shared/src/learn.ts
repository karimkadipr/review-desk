import { z } from "zod";

export const learnItemKindSchema = z.enum([
  "library",
  "language-feature",
  "database",
  "pattern",
  "api",
  "tooling",
  "security",
]);

// What Claude returns per item. Word and line limits live in the prompt only, as in triage.
export const learnItemAnswerSchema = z.object({
  title: z.string().min(1),
  kind: learnItemKindSchema,
  isNewDependency: z.boolean(),
  whyItMatters: z.string(),
  explanationMd: z.string(),
  exampleFromDiff: z.object({ path: z.string(), snippet: z.string() }),
  pitfalls: z.array(z.string()).max(3),
  learnMoreQuery: z.string(),
});

export const learnAnswerSchema = z.object({
  items: z.array(learnItemAnswerSchema),
});

// id is derived from kind and title by the server; isSnippetInDiff says whether the snippet was found in that file's diff.
export const learnItemSchema = learnItemAnswerSchema.extend({
  id: z.string(),
  isSnippetInDiff: z.boolean(),
});

export const learnRunResponseSchema = z.object({
  learnItems: z.array(learnItemSchema),
  batchCount: z.number().int().nonnegative(),
  failedBatchCount: z.number().int().nonnegative(),
  cachedCallCount: z.number().int().nonnegative(),
  sentFileCount: z.number().int().nonnegative(),
  mergeFailureMessage: z.string().nullable(),
  // The diff hash of every changed file at run time, so the web can tell when the briefing is out of date.
  diffHashByPath: z.record(z.string(), z.string().nullable()),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// Streamed as server-sent events by POST /api/learn. Batch items are shown at once and replaced by the merged list.
export const learnRunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), batchCount: z.number().int().nonnegative() }),
  z.object({
    type: z.literal("batch-completed"),
    completedBatchCount: z.number().int().positive(),
    batchCount: z.number().int().positive(),
    learnItems: z.array(learnItemSchema),
  }),
  z.object({ type: z.literal("merging") }),
  z.object({ type: z.literal("completed"), learnRun: learnRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type LearnItemKind = z.infer<typeof learnItemKindSchema>;
export type LearnItemAnswer = z.infer<typeof learnItemAnswerSchema>;
export type LearnAnswer = z.infer<typeof learnAnswerSchema>;
export type LearnItem = z.infer<typeof learnItemSchema>;
export type LearnRunResponse = z.infer<typeof learnRunResponseSchema>;
export type LearnRunEvent = z.infer<typeof learnRunEventSchema>;
