// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const RISKS_PROMPT_VERSION = "1";

export const RISKS_FEATURE_NAME = "risks";

export const RISKS_ANSWER_DESCRIPTION = `{
  "claims": [                  // 0–20: what the coding agent (or a commit message) said was done, checked against the diff
    {
      "claim": string,         // max 15 words, in your words: "Added tests for an empty form", "Validated the site id"
      "source": "session" | "commit",
      "verdict": "done" | "partial" | "missing",   // done: the diff shows it; partial: some of it; missing: not in the diff
      "evidence": string,      // max 30 words: what the diff shows, naming the file or function
      "paths": string[]        // repository paths that show it, or where it should be
    }
  ],
  "impacts": [                 // 0–15: existing code whose behaviour or contract the branch changed, and who relies on it
    {
      "id": string,            // short kebab-case, unique
      "title": string,         // max 8 words, the existing thing: "GET /api/sites/:id response", "users.role column", "formatDate()"
      "kind": "api" | "schema" | "function" | "type" | "config" | "behavior" | "dependency" | "other",
      "risk": "high" | "medium" | "low",           // high: data loss, security, or callers that will break
      "whatChanged": string,   // max 30 words: before → after
      "whatCouldBreak": string,// max 30 words: what happens to a caller that wasn't updated
      "paths": string[],       // where the changed thing lives
      "dependents": [          // 0–15: real code that uses it, found by searching the repository
        {
          "path": string,
          "note": string,      // max 15 words: how it uses it
          "handling": "updated" | "not-updated" | "unclear"   // updated: this branch changed it to match
        }
      ]
    }
  ]
}`;
