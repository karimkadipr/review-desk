import { z } from "zod";

// A file the agent had trouble with: edited again and again, edits it took back, or edited after a correction.
export const roughSpotSchema = z.object({
  path: z.string(),
  editCount: z.number().int().nonnegative(),
  // Edits that put back exactly what an earlier edit replaced.
  undoCount: z.number().int().nonnegative(),
  // Edits that didn't apply (the text to replace wasn't found, the file had changed).
  failedEditCount: z.number().int().nonnegative(),
  // Edits made in reply to a message of yours that reads as a correction.
  editsAfterCorrectionCount: z.number().int().nonnegative(),
  score: z.number(),
});

export const failedCommandSchema = z.object({
  command: z.string(),
  // The start of the error output.
  errorExcerpt: z.string(),
  failureCount: z.number().int().positive(),
  lastFailedAt: z.string(),
});

export const sessionTurnSchema = z.object({
  timestamp: z.string(),
  sessionTitle: z.string().nullable(),
  // What you typed.
  request: z.string(),
  isCorrection: z.boolean(),
  wasInterrupted: z.boolean(),
  editCount: z.number().int().nonnegative(),
  failedCommandCount: z.number().int().nonnegative(),
  // Changed files the agent edited in reply, repository-relative.
  editedPaths: z.array(z.string()),
});

// GET /api/session-report: read from Claude Code's session files since the branch started; never calls Claude.
export const sessionReportResponseSchema = z.object({
  sessionCount: z.number().int().nonnegative(),
  roughSpots: z.array(roughSpotSchema),
  failedCommands: z.array(failedCommandSchema),
  turns: z.array(sessionTurnSchema),
  totals: z.object({
    requests: z.number().int().nonnegative(),
    corrections: z.number().int().nonnegative(),
    interruptions: z.number().int().nonnegative(),
    rejectedToolCalls: z.number().int().nonnegative(),
    edits: z.number().int().nonnegative(),
    undoneEdits: z.number().int().nonnegative(),
    failedCommands: z.number().int().nonnegative(),
  }),
});

export type RoughSpot = z.infer<typeof roughSpotSchema>;
export type FailedCommand = z.infer<typeof failedCommandSchema>;
export type SessionTurn = z.infer<typeof sessionTurnSchema>;
export type SessionReportResponse = z.infer<typeof sessionReportResponseSchema>;
