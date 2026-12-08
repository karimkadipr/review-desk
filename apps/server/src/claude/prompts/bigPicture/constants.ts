// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const BIG_PICTURE_PROMPT_VERSION = "1";

export const BIG_PICTURE_FEATURE_NAME = "big-picture";

export const BIG_PICTURE_ANSWER_DESCRIPTION = `{
  "overview": {
    "requirement": string,     // max 80 words: what the developer set out to build, from their requests and the commits
    "summary": string,         // max 150 words: what was built and how the parts work together, end to end
    "parts": [                 // 3–15 building blocks of the feature, in the order data meets them (database first is fine)
      {
        "name": string,        // concrete: "risk_assessments table", "POST /api/risk-assessments", "RiskForm page"
        "kind": "table" | "query" | "endpoint" | "page" | "component" | "service" | "job" | "config" | "other",
        "description": string, // max 30 words: what it does in this feature
        "paths": string[],     // repository paths where it lives
        "status": "new" | "changed" | "unchanged"   // unchanged: existing code the feature relies on
      }
    ],
    "reviewFocus": string[]    // 0–5, max 25 words each: big-picture questions worth checking (data integrity, missing pieces, a flow that skips validation). No line-level nits.
  },
  "flows": [                   // 1–10: how data moves for each thing the feature does
    {
      "id": string,            // short kebab-case, unique
      "name": string,          // max 8 words: "Saving a risk assessment", "Listing overdue invoices"
      "direction": "write" | "read" | "read-write" | "background",
      "trigger": string,       // max 15 words: what starts it
      "summary": string,       // max 40 words
      "steps": [               // 2–12, in execution order, from where it starts to where it ends (client to database for writes, database to client for reads)
        {
          "layer": "client" | "api" | "server" | "database" | "queue" | "external" | "other",
          "title": string,     // max 10 words: "RiskForm submits the answers", "INSERT into risk_assessments"
          "detail": string,    // max 40 words: what happens to the data here (validated, transformed, which columns, which filter)
          "code": string,      // max 8 lines copied exactly from the file as it is now: the call, query or command; "" if none fits
          "path": string,      // repository path of that file
          "status": "new" | "changed" | "unchanged"
        }
      ]
    }
  ]
}`;
