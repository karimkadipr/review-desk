import type { KnownLearnTopic, LearnItemAnswer } from "@reviewdesk/shared";
import { LEARN_ITEM_OBJECT_DESCRIPTION, LEARN_RULES, MAXIMUM_LEARN_ITEMS, NO_SKILL_LEVEL_TEXT } from "./constants";

type BuildLearnMergePromptInput = {
  learnItemAnswers: readonly LearnItemAnswer[];
  knownLearnTopics: readonly KnownLearnTopic[];
  learnSkillLevel: string;
};

// The merge never sees the diffs: it may only pick, combine and reorder items, so snippets stay quoted from the diff.
export function buildLearnMergePrompt({ learnItemAnswers, knownLearnTopics, learnSkillLevel }: BuildLearnMergePromptInput) {
  const knownTopicLines =
    knownLearnTopics.length === 0
      ? "(none)"
      : knownLearnTopics.map((knownTopic) => `- ${knownTopic.title} (${knownTopic.kind})`).join("\n");

  return `You are editing a briefing for a developer who must review a large AI-generated change.
The items below were written separately for different parts of the change, so some cover the same topic.
Produce the final briefing:
- Merge items about the same topic into one. Keep the best explanation, and copy exampleFromDiff from one of the merged items unchanged: never edit a snippet or a path.
- Set isNewDependency to true if any merged item has it true.
- Drop every item about a topic the reader already knows (listed below), even if its title is worded differently.
${LEARN_RULES}
Return ONLY JSON matching this schema: { "items": [ <item> ] }, at most ${MAXIMUM_LEARN_ITEMS} items, where each item is:
${LEARN_ITEM_OBJECT_DESCRIPTION}
No prose outside the JSON.

<reader-experience>
${learnSkillLevel.trim() === "" ? NO_SKILL_LEVEL_TEXT : learnSkillLevel.trim()}
</reader-experience>

<known-topics>
${knownTopicLines}
</known-topics>

<items>
${JSON.stringify(learnItemAnswers, null, 1)}
</items>
`;
}
