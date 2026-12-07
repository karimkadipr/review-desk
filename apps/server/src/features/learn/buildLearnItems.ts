import { isKnownLearnTopic, normalizeLearnTopicTitle } from "@reviewdesk/shared";
import type { KnownLearnTopic, LearnItem, LearnItemAnswer } from "@reviewdesk/shared";
import { hashContent } from "../../git/hashContent";
import { MAXIMUM_LEARN_ITEMS } from "../../claude/prompts/learn/constants";
import { isSnippetInDiff } from "./isSnippetInDiff";
import type { LearnInputFile } from "./selectLearnInputFiles";

export function buildLearnItemId(learnItemAnswer: Pick<LearnItemAnswer, "kind" | "title">) {
  return hashContent(`${learnItemAnswer.kind}\0${normalizeLearnTopicTitle(learnItemAnswer.title)}`).slice(0, 16);
}

// A snippet counts only if it is in the diff of a file that was sent; a rename may be cited by its old path.
function findSentDiffText(sentFiles: readonly LearnInputFile[], filePath: string) {
  return sentFiles.find((sentFile) => sentFile.path === filePath || sentFile.previousPath === filePath)?.diffText;
}

// Adds ids, checks snippets against the real diffs, drops known topics and repeats, and keeps the first 12.
export function buildLearnItems(
  learnItemAnswers: readonly LearnItemAnswer[],
  sentFiles: readonly LearnInputFile[],
  knownLearnTopics: readonly KnownLearnTopic[],
): LearnItem[] {
  const learnItemById = new Map<string, LearnItem>();
  learnItemAnswers.forEach((learnItemAnswer) => {
    const id = buildLearnItemId(learnItemAnswer);
    if (learnItemById.has(id) || isKnownLearnTopic({ id, title: learnItemAnswer.title }, knownLearnTopics)) return;
    const sentDiffText = findSentDiffText(sentFiles, learnItemAnswer.exampleFromDiff.path);
    learnItemById.set(id, {
      ...learnItemAnswer,
      id,
      isSnippetInDiff: sentDiffText !== undefined && isSnippetInDiff(learnItemAnswer.exampleFromDiff.snippet, sentDiffText),
    });
  });
  return [...learnItemById.values()].slice(0, MAXIMUM_LEARN_ITEMS);
}
