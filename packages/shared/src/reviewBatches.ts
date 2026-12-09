import { z } from "zod";
import { agentRequestSchema } from "./agentContext";

// What Claude returns: the changed files split into small features to review one at a time, grouped by the part of the
// product they belong to. Requests are named by their number in the prompt ("R3"), so the server can quote them exactly.
export const reviewBatchFileAnswerSchema = z.object({
  path: z.string(),
  role: z.string(),
});

export const reviewBatchAnswerSchema = z.object({
  title: z.string().min(1),
  summary: z.string(),
  requestIds: z.array(z.string()),
  files: z.array(reviewBatchFileAnswerSchema),
});

export const reviewBatchSectionAnswerSchema = z.object({
  title: z.string().min(1),
  batches: z.array(reviewBatchAnswerSchema),
});

export const reviewBatchesAnswerSchema = z.object({
  sections: z.array(reviewBatchSectionAnswerSchema),
});

// After the server's checks: only files that are really changed, each once per batch, and the requests quoted in full.
export const reviewBatchSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  requests: z.array(agentRequestSchema),
  files: z.array(reviewBatchFileAnswerSchema),
});

export const reviewBatchSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  batches: z.array(reviewBatchSchema),
});

export const reviewBatchesRunResponseSchema = z.object({
  sections: z.array(reviewBatchSectionSchema),
  // Changed files Claude put in no batch, so none is left out of the review.
  unbatchedFilePaths: z.array(z.string()),
  // The diff hash of every changed file at run time, so the web can tell which files changed since.
  diffHashByPath: z.record(z.string(), z.string().nullable()),
  isFromCache: z.boolean(),
  generatedAt: z.string(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// GET /api/review-batches: the last batches made on this branch, or null.
export const storedReviewBatchesResponseSchema = z.object({
  reviewBatchesRun: reviewBatchesRunResponseSchema.nullable(),
});

// Streamed as server-sent events by POST /api/review-batches.
export const reviewBatchesRunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), fileCount: z.number().int().nonnegative() }),
  z.object({ type: z.literal("activity"), message: z.string() }),
  z.object({ type: z.literal("completed"), reviewBatchesRun: reviewBatchesRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type ReviewBatchFileAnswer = z.infer<typeof reviewBatchFileAnswerSchema>;
export type ReviewBatchesAnswer = z.infer<typeof reviewBatchesAnswerSchema>;
export type ReviewBatch = z.infer<typeof reviewBatchSchema>;
export type ReviewBatchSection = z.infer<typeof reviewBatchSectionSchema>;
export type ReviewBatchesRunResponse = z.infer<typeof reviewBatchesRunResponseSchema>;
export type StoredReviewBatchesResponse = z.infer<typeof storedReviewBatchesResponseSchema>;
export type ReviewBatchesRunEvent = z.infer<typeof reviewBatchesRunEventSchema>;
