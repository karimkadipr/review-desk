import { z } from "zod";
import { runActivityEventSchema } from "./runActivity";
import { branchComparisonSchema } from "./settings";

// One run checks two things the diff alone doesn't answer: whether what the agent said it did is in the code, and
// which existing code the change could break.

export const claimVerdictSchema = z.enum(["done", "partial", "missing"]);

export const claimSchema = z.object({
  // What the agent said, in a few words: "Added tests for the empty form".
  claim: z.string().min(1),
  // Where it said it: "session" for the agent's own messages, "commit" for a commit message.
  source: z.enum(["session", "commit"]).catch("session"),
  verdict: claimVerdictSchema.catch("partial"),
  // What the diff shows, in a sentence.
  evidence: z.string(),
  paths: z.array(z.string()),
});

export const impactKindSchema = z.enum(["api", "schema", "function", "type", "config", "behavior", "dependency", "other"]);

export const impactRiskSchema = z.enum(["high", "medium", "low"]);

// Whether the code that depends on the change was updated with it.
export const impactHandlingSchema = z.enum(["updated", "not-updated", "unclear"]);

export const impactDependentSchema = z.object({
  path: z.string(),
  // How it uses the changed thing: "calls getRisk() and reads .score".
  note: z.string(),
  handling: impactHandlingSchema.catch("unclear"),
});

export const impactSchema = z.object({
  id: z.string().min(1),
  // The existing thing whose meaning changed: "GET /api/sites/:id response", "users.role column".
  title: z.string().min(1),
  kind: impactKindSchema.catch("other"),
  risk: impactRiskSchema.catch("medium"),
  // Before → after, in a sentence or two.
  whatChanged: z.string(),
  // What could go wrong if a dependent wasn't updated.
  whatCouldBreak: z.string(),
  paths: z.array(z.string()),
  dependents: z.array(impactDependentSchema).max(15),
});

export const risksAnswerSchema = z.object({
  claims: z.array(claimSchema).max(20),
  impacts: z.array(impactSchema).max(15),
});

export const risksRunResponseSchema = risksAnswerSchema.extend({
  branchComparison: branchComparisonSchema,
  isFromCache: z.boolean(),
  isCurrent: z.boolean(),
  generatedAt: z.string(),
  costUsd: z.number(),
  durationMilliseconds: z.number(),
});

export const storedRisksResponseSchema = z.object({ risksRun: risksRunResponseSchema.nullable() });

export const risksRunEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), changedFileCount: z.number().int().nonnegative(), sessionMessageCount: z.number().int().nonnegative() }),
  runActivityEventSchema,
  z.object({ type: z.literal("completed"), risksRun: risksRunResponseSchema }),
  z.object({ type: z.literal("failed"), message: z.string() }),
]);

export type ClaimVerdict = z.infer<typeof claimVerdictSchema>;
export type Claim = z.infer<typeof claimSchema>;
export type ImpactKind = z.infer<typeof impactKindSchema>;
export type ImpactRisk = z.infer<typeof impactRiskSchema>;
export type ImpactHandling = z.infer<typeof impactHandlingSchema>;
export type ImpactDependent = z.infer<typeof impactDependentSchema>;
export type Impact = z.infer<typeof impactSchema>;
export type RisksAnswer = z.infer<typeof risksAnswerSchema>;
export type RisksRunResponse = z.infer<typeof risksRunResponseSchema>;
export type RisksRunEvent = z.infer<typeof risksRunEventSchema>;
