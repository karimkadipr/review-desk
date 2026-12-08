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
  // Decisions, flows, impacts and red flags marked reviewed, by item key (branch, kind and what identifies the item),
  // each with the fingerprint of its files' diffs at the time: once they change, the item needs another look.
  reviewedItemFingerprintByKey: z.record(z.string(), z.string()).default({}),
});

export const fileReviewUpdateSchema = z.object({
  path: z.string().min(1),
  diffHash: z.string().nullable(),
  isReviewed: z.boolean(),
});

export const itemReviewUpdateSchema = z.object({
  itemKey: z.string().min(1).max(2000),
  fingerprint: z.string().max(200),
  isReviewed: z.boolean(),
});

export const learnSkillLevelUpdateSchema = z.object({
  learnSkillLevel: z.string().max(1000),
});

export const knownLearnTopicUpdateSchema = z.object({
  knownLearnTopic: knownLearnTopicSchema,
  isKnown: z.boolean(),
});

export const EMPTY_REVIEW_STATE: ReviewState = {
  reviewedDiffHashByPath: {},
  learnSkillLevel: "",
  knownLearnTopics: [],
  reviewedItemFingerprintByKey: {},
};

export type ReviewState = z.infer<typeof reviewStateSchema>;
export type FileReviewUpdate = z.infer<typeof fileReviewUpdateSchema>;
export type ItemReviewUpdate = z.infer<typeof itemReviewUpdateSchema>;
export type KnownLearnTopic = z.infer<typeof knownLearnTopicSchema>;
export type LearnSkillLevelUpdate = z.infer<typeof learnSkillLevelUpdateSchema>;
export type KnownLearnTopicUpdate = z.infer<typeof knownLearnTopicUpdateSchema>;
