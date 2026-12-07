// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const LEARN_PROMPT_VERSION = "1";

export const LEARN_BATCH_FEATURE_NAME = "learn-batch";

export const LEARN_MERGE_FEATURE_NAME = "learn-merge";

export const MAXIMUM_LEARN_ITEMS = 12;

export const LEARN_ITEM_OBJECT_DESCRIPTION = `{
  "title": string,             // the topic, max 6 words, e.g. "Postgres partial indexes"
  "kind": "library" | "language-feature" | "database" | "pattern" | "api" | "tooling" | "security",
  "isNewDependency": boolean,  // true only if the dependency manifests show this library being added in this change
  "whyItMatters": string,      // why the reviewer needs this to understand the change, max 40 words
  "explanationMd": string,     // 80–200 words of markdown in plain language: what it is and how this change uses it
  "exampleFromDiff": {
    "path": string,            // exactly as written in the FILE header
    "snippet": string          // max 15 lines copied exactly from that file's diff, without the leading +/- markers
  },
  "pitfalls": string[],        // 0–3 ways this is commonly misused, each max 20 words
  "learnMoreQuery": string     // a web search phrase, never a URL
}`;

export const LEARN_RULES = `- Only include things actually present in the diffs. Quote the snippet exactly as it appears in the diff.
- Prefer what is new, unusual or easy to misuse. Skip common basics unless the reader's experience says otherwise.
- Never write URLs or links, and never state version numbers.
- At most ${MAXIMUM_LEARN_ITEMS} items, sorted by how much they matter for understanding this change.`;

export const NO_SKILL_LEVEL_TEXT =
  "Not given. Assume a professional developer who knows mainstream languages and frameworks well.";
