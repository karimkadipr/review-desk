import { z } from "zod";

// The account Claude Code is signed in with, the one every Reviewdesk run is billed to.
export const claudeAccountResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("signed-in"),
    // "claude.ai" for a Claude subscription; anything else is an API key or a cloud provider.
    authMethod: z.string(),
    email: z.string().nullable(),
    organizationName: z.string().nullable(),
    // e.g. "Max 20x", "Pro"; null when Claude Code doesn't say.
    planName: z.string().nullable(),
    // The Claude Code config folder the login lives in.
    configDirectory: z.string().nullable(),
  }),
  z.object({ status: z.literal("signed-out"), configDirectory: z.string().nullable() }),
  // Claude Code is missing, too old to report its login, or failed: message says which.
  z.object({ status: z.literal("unknown"), message: z.string() }),
]);

export type ClaudeAccountResponse = z.infer<typeof claudeAccountResponseSchema>;
