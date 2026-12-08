import { z } from "zod";

// Sent while a long Claude run works: one line each time Claude reads a file, searches or lists files.
export const runActivityEventSchema = z.object({ type: z.literal("activity"), message: z.string() });

export type RunActivityEvent = z.infer<typeof runActivityEventSchema>;
