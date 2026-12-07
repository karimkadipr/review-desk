import { z } from "zod";
import { learnItemKindSchema } from "./learn";

export const knownLearnTopicSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  kind: learnItemKindSchema,
});

// A file counts as reviewed only while its current diff hash equals the one stored here.
// The Learn fields have defaults, so a state.json written before Milestone 2 still parses.
export const reviewStateSchema = z.object({
  reviewedDiffHashByPath: z.record(z.string(), z.string().nullable()),
  learnSkillLevel: z.string().default(""),
  knownLearnTopics: z.array(knownLearnTopicSchema).default([]),
});

export const fileReviewUpdateSchema = z.object({
  path: z.string().min(1),
  diffHash: z.string().nullable(),
  isReviewed: z.boolean(),
});

export const learnSkillLevelUpdateSchema = z.object({
  learnSkillLevel: z.string().max(1000),
});

export const knownLearnTopicUpdateSchema = z.object({
  knownLearnTopic: knownLearnTopicSchema,
  isKnown: z.boolean(),
});

export const EMPTY_REVIEW_STATE: ReviewState = { reviewedDiffHashByPath: {}, learnSkillLevel: "", knownLearnTopics: [] };

export type ReviewState = z.infer<typeof reviewStateSchema>;
export type FileReviewUpdate = z.infer<typeof fileReviewUpdateSchema>;
export type KnownLearnTopic = z.infer<typeof knownLearnTopicSchema>;
export type LearnSkillLevelUpdate = z.infer<typeof learnSkillLevelUpdateSchema>;
export type KnownLearnTopicUpdate = z.infer<typeof knownLearnTopicUpdateSchema>;
