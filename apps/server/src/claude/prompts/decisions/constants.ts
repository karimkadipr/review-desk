// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const DECISIONS_PROMPT_VERSION = "2";

export const DECISIONS_FEATURE_NAME = "decisions";

export const DECISION_OBJECT_DESCRIPTION = `{
  "id": string,              // a log entry's id unchanged; otherwise a short kebab-case id you choose, unique
  "title": string,           // max 6 words: it is the node label on a map
  "question": string,        // the question the decision answers, e.g. "How should retention be enforced?"
  "chosen": string,          // max 10 words
  "alternatives": [ { "option": string, "whyRejected": string } ],   // 0–3; whyRejected max 15 words, "" if no source says
  "reason": string,          // max 30 words
  "files": string[],         // repository paths the decision touched, exactly as written in the sources
  "area": string,            // a short lane name, e.g. "Data model", "Auth", "API", "UI", "Infrastructure", "Testing"
  "risk": "low" | "medium" | "high",
  "source": "log" | "transcript" | "inferred",
  "evidence": string         // max 25 words copied exactly from the source (see the rules)
}`;
