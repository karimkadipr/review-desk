import { z } from "zod";

// What the free scan of the branch's diff looks for: the shortcuts a coding agent takes to make work look finished.
export const redFlagKindSchema = z.enum([
  "test-skipped",
  "test-deleted",
  "assertions-removed",
  "check-removed",
  "error-swallowed",
  "type-check-bypassed",
  "unfinished",
  "placeholder-data",
  "debug-left",
  "dependency-added",
]);

export const redFlagSeveritySchema = z.enum(["high", "medium", "low"]);

export const redFlagSchema = z.object({
  kind: redFlagKindSchema,
  severity: redFlagSeveritySchema,
  path: z.string(),
  // The line in the file as it is now for an added line, in the old file for a removed one; null for a whole file.
  line: z.number().int().positive().nullable(),
  // The line itself, trimmed; or a short description for a whole-file flag.
  excerpt: z.string(),
  isRemovedLine: z.boolean(),
});

// GET /api/red-flags: the scan runs on every request; it reads Git, never Claude.
export const redFlagsResponseSchema = z.object({
  redFlags: z.array(redFlagSchema),
  scannedFileCount: z.number().int().nonnegative(),
  // True when there were more flags than are listed.
  isTruncated: z.boolean(),
});

export type RedFlagKind = z.infer<typeof redFlagKindSchema>;
export type RedFlagSeverity = z.infer<typeof redFlagSeveritySchema>;
export type RedFlag = z.infer<typeof redFlagSchema>;
export type RedFlagsResponse = z.infer<typeof redFlagsResponseSchema>;
