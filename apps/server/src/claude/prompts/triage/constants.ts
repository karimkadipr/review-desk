// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const TRIAGE_PROMPT_VERSION = "1";

export const TRIAGE_FEATURE_NAME = "triage";

export const TRIAGE_SCORING_GUIDE = `- 9–10: auth, permissions, tenant isolation, data deletion, migrations, audit or log integrity, money, secrets, crypto.
- 7–8: business logic, queries, API contracts, validation, error handling, concurrency.
- 4–6: non-critical logic, integrations, tests for important code.
- 2–3: UI behavior with no data impact, refactors, renames.
- 1: styling, copy, formatting, generated files, lockfiles.
- If unsure, score higher, not lower. Low confidence means at least 5.`;

export const TRIAGE_FILE_OBJECT_DESCRIPTION = `{
  "path": string,          // exactly as written in the FILE header
  "score": integer 1–10,
  "category": "security" | "data" | "business-logic" | "api" | "ui" | "config" | "tests" | "generated" | "docs" | "other",
  "reason": string,        // why this score, max 20 words
  "summary": string,       // what changed, max 30 words
  "watchFor": string[],    // 0–3 concrete things to check, each max 15 words
  "confidence": "low" | "medium" | "high"
}`;
