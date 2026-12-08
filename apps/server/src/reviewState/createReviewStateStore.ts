import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  applyFileReviewUpdate,
  applyItemReviewUpdate,
  applyKnownLearnTopicUpdate,
  EMPTY_REVIEW_STATE,
  reviewStateSchema,
  type FileReviewUpdate,
  type ItemReviewUpdate,
  type KnownLearnTopicUpdate,
  type ReviewState,
} from "@reviewdesk/shared";
import { REVIEWDESK_FOLDER_NAME } from "../cache/constants";
import { ensureReviewdeskFolder } from "../cache/ensureReviewdeskFolder";
import { writeFileAtomically } from "../cache/writeFileAtomically";
import { REVIEW_STATE_FILE_NAME } from "./constants";

export type ReviewStateStore = ReturnType<typeof createReviewStateStore>;

export function createReviewStateStore(resolveRepositoryRootPath: () => Promise<string>) {
  // Updates run one after another, so two quick clicks never overwrite each other's change.
  let previousUpdate: Promise<unknown> = Promise.resolve();

  // A missing or corrupt file starts empty: losing ticks is better than refusing to start.
  async function readReviewState(): Promise<ReviewState> {
    const repositoryRootPath = await resolveRepositoryRootPath();
    const reviewStateFilePath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, REVIEW_STATE_FILE_NAME);
    const reviewStateText = await readFile(reviewStateFilePath, "utf8").catch(() => undefined);
    if (reviewStateText === undefined) return EMPTY_REVIEW_STATE;
    try {
      const parsedReviewState = reviewStateSchema.safeParse(JSON.parse(reviewStateText));
      return parsedReviewState.success ? parsedReviewState.data : EMPTY_REVIEW_STATE;
    } catch {
      return EMPTY_REVIEW_STATE;
    }
  }

  async function saveReviewState(applyUpdate: (reviewState: ReviewState) => ReviewState): Promise<ReviewState> {
    const updatedReviewState = applyUpdate(await readReviewState());

    const reviewdeskFolderPath = await ensureReviewdeskFolder(await resolveRepositoryRootPath());
    const updatedReviewStateText = `${JSON.stringify(updatedReviewState, null, 2)}\n`;
    await writeFileAtomically(path.join(reviewdeskFolderPath, REVIEW_STATE_FILE_NAME), updatedReviewStateText);
    return updatedReviewState;
  }

  function updateReviewState(applyUpdate: (reviewState: ReviewState) => ReviewState) {
    const update = previousUpdate.then(() => saveReviewState(applyUpdate));
    previousUpdate = update.catch(() => undefined);
    return update;
  }

  return {
    readReviewState,
    updateFileReview: (fileReviewUpdate: FileReviewUpdate) =>
      updateReviewState((reviewState) => applyFileReviewUpdate(reviewState, fileReviewUpdate)),
    updateItemReview: (itemReviewUpdate: ItemReviewUpdate) =>
      updateReviewState((reviewState) => applyItemReviewUpdate(reviewState, itemReviewUpdate)),
    updateLearnSkillLevel: (learnSkillLevel: string) =>
      updateReviewState((reviewState) => ({ ...reviewState, learnSkillLevel: learnSkillLevel.trim() })),
    updateKnownLearnTopic: (knownLearnTopicUpdate: KnownLearnTopicUpdate) =>
      updateReviewState((reviewState) => applyKnownLearnTopicUpdate(reviewState, knownLearnTopicUpdate)),
  };
}
