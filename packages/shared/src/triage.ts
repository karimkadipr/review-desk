import { z } from "zod";

export const triageCategorySchema = z.enum([
  "security",
  "data",
  "business-logic",
  "api",
  "ui",
  "config",
  "tests",
  "generated",
  "docs",
  "other",
]);

export const triageConfidenceSchema = z.enum(["low", "medium", "high"]);

// How the diff compares with what the developer asked the coding agent for. Absent when no session history was found.
export const intentMatchSchema = z.enum(["matches", "beyond-request", "unclear"]);

// Word limits live in the prompt only: failing validation on a 21-word reason would cost a retry.
export const fileTriageSchema = z.object({
  path: z.string(),
  score: z.number().int().min(1).max(10),
  category: triageCategorySchema,
  reason: z.string(),
  summary: z.string(),
  watchFor: z.array(z.string()).max(3),
  confidence: triageConfidenceSchema,
  intentMatch: intentMatchSchema.optional(),
  intentNote: z.string().optional(),
});

export const triageBatchResponseSchema = z.object({
  files: z.array(fileTriageSchema),
});

// ai: Claude's score (possibly raised to an always_high floor). The others never asked Claude about this file.
export const triageScoreSourceSchema = z.enum([
  "ai",
  "always-low-rule",
  "always-high-rule",
  "secret-file",
  "missing-from-answer",
  "batch-failed",
  "not-scored",
]);

export const triagedFileSchema = fileTriageSchema.extend({
  score: z.number().int().min(1).max(10).nullable(),
  diffHash: z.string().nullable(),
  scoreSource: triageScoreSourceSchema,
  isRaisedToRuleFloor: z.boolean(),
});

export const triageRunResponseSchema = z.object({
  triagedFiles: z.array(triagedFileSchema),
  batchCount: z.number().int().nonnegative(),
  failedBatchCount: z.number().int().nonnegative(),
  cachedFileCount: z.number().int().nonnegative(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

// Streamed as server-sent events by POST /api/triage; "started" carries every result known without calling Claude.
export const triageRunEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("started"),
    batchCount: z.number().int().nonnegative(),
    triagedFiles: z.array(triagedFileSchema),
  }),
  z.object({
    type: z.literal("batch-completed"),
    completedBatchCount: z.number().int().positive(),
    batchCount: z.number().int().positive(),
    triagedFiles: z.array(triagedFileSchema),
  }),
  z.object({ type: z.literal("completed"), triageRun: triageRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type TriageCategory = z.infer<typeof triageCategorySchema>;
export type TriageScoreSource = z.infer<typeof triageScoreSourceSchema>;
export type TriagedFile = z.infer<typeof triagedFileSchema>;
export type TriageRunResponse = z.infer<typeof triageRunResponseSchema>;
export type TriageRunEvent = z.infer<typeof triageRunEventSchema>;
export type IntentMatch = z.infer<typeof intentMatchSchema>;
export type TriageConfidence = z.infer<typeof triageConfidenceSchema>;
export type FileTriage = z.infer<typeof fileTriageSchema>;
export type TriageBatchResponse = z.infer<typeof triageBatchResponseSchema>;

// The reviewer's own scoring rules, in plain words, added to the triage prompt for this repository.
export const TRIAGE_RULES_MAX_CHARACTERS = 4000;

export const triageRulesSchema = z.object({
  rulesText: z.string().max(TRIAGE_RULES_MAX_CHARACTERS),
});

export type TriageRules = z.infer<typeof triageRulesSchema>;
