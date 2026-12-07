import { z } from "zod";

export const claudeConnectionTestResponseSchema = z.object({
  greeting: z.string(),
  attemptCount: z.number().int().positive(),
  durationMilliseconds: z.number().nonnegative(),
  costUsd: z.number().nonnegative(),
});

export type ClaudeConnectionTestResponse = z.infer<typeof claudeConnectionTestResponseSchema>;
