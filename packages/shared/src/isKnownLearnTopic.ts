import type { LearnItem } from "./learn";
import type { KnownLearnTopic } from "./reviewState";

// "Postgres partial indexes" and "postgres  Partial-Indexes" are the same topic.
export function normalizeLearnTopicTitle(title: string) {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Exact matches only; the merge prompt catches reworded titles of a known topic.
export function isKnownLearnTopic(learnItem: Pick<LearnItem, "id" | "title">, knownLearnTopics: readonly KnownLearnTopic[]) {
  const normalizedTitle = normalizeLearnTopicTitle(learnItem.title);
  return knownLearnTopics.some(
    (knownTopic) => knownTopic.id === learnItem.id || normalizeLearnTopicTitle(knownTopic.title) === normalizedTitle,
  );
}
