import { z } from "zod";

export const healthResponseSchema = z.object({
  isOk: z.literal(true),
  repositoryPath: z.string(),
  serverVersion: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
