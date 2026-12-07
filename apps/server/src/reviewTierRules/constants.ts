import { z } from "zod";

export const REVIEW_TIER_RULES_FILE_NAME = ".review-tiers.yml";

export const ALWAYS_HIGH_SCORE_FLOOR = 8;

export const ALWAYS_LOW_SCORE = 1;

export const reviewTierRulesFileSchema = z
  .object({
    always_high: z.array(z.string().min(1)).nullish(),
    always_low: z.array(z.string().min(1)).nullish(),
  })
  .strict();
