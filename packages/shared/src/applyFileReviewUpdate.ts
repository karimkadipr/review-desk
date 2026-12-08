import type { FileReviewUpdate, ItemReviewUpdate, KnownLearnTopicUpdate, ReviewState } from "./reviewState";

export function applyFileReviewUpdate(reviewState: ReviewState, fileReviewUpdate: FileReviewUpdate): ReviewState {
  const otherFileEntries = Object.entries(reviewState.reviewedDiffHashByPath).filter(
    ([reviewedFilePath]) => reviewedFilePath !== fileReviewUpdate.path,
  );
  const updatedFileEntries = fileReviewUpdate.isReviewed
    ? [...otherFileEntries, [fileReviewUpdate.path, fileReviewUpdate.diffHash] as const]
    : otherFileEntries;
  // fromEntries defines own properties, so a path such as "__proto__" stays an ordinary key.
  return { ...reviewState, reviewedDiffHashByPath: Object.fromEntries(updatedFileEntries) };
}

export function applyKnownLearnTopicUpdate(
  reviewState: ReviewState,
  { knownLearnTopic, isKnown }: KnownLearnTopicUpdate,
): ReviewState {
  const otherKnownTopics = reviewState.knownLearnTopics.filter(
    (existingTopic) => existingTopic.id !== knownLearnTopic.id,
  );
  return { ...reviewState, knownLearnTopics: isKnown ? [...otherKnownTopics, knownLearnTopic] : otherKnownTopics };
}

export function applyItemReviewUpdate(reviewState: ReviewState, { itemKey, fingerprint, isReviewed }: ItemReviewUpdate): ReviewState {
  const otherItemEntries = Object.entries(reviewState.reviewedItemFingerprintByKey).filter(
    ([reviewedItemKey]) => reviewedItemKey !== itemKey,
  );
  const updatedItemEntries = isReviewed ? [...otherItemEntries, [itemKey, fingerprint] as const] : otherItemEntries;
  return { ...reviewState, reviewedItemFingerprintByKey: Object.fromEntries(updatedItemEntries) };
}
