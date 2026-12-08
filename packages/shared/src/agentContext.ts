import { z } from "zod";

// Something the developer typed to the coding agent, read from its Claude Code session history.
export const agentRequestSchema = z.object({
  text: z.string(),
  timestamp: z.string(),
  sessionTitle: z.string().nullable(),
});

// Why the coding agent edited one changed file: the requests behind its edits and what it said while making them.
export const fileAgentContextSchema = z.object({
  path: z.string(),
  requests: z.array(agentRequestSchema),
  agentNotes: z.array(z.string()),
  // Set when a helper agent made the edits: the task it was given, in a few words.
  helperAgentTasks: z.array(z.string()),
  editCount: z.number().int().nonnegative(),
  lastEditedAt: z.string(),
});

// GET /api/agent-context. sessionCount 0 means no session history was found, so the UI shows nothing about it.
export const agentContextResponseSchema = z.object({
  sessionCount: z.number().int().nonnegative(),
  // Every request since the last commit, oldest first: the task as a whole.
  taskRequests: z.array(agentRequestSchema),
  files: z.array(fileAgentContextSchema),
});

export type AgentRequest = z.infer<typeof agentRequestSchema>;
export type FileAgentContext = z.infer<typeof fileAgentContextSchema>;
export type AgentContextResponse = z.infer<typeof agentContextResponseSchema>;
