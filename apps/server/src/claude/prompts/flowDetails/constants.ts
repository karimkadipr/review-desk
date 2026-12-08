// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const FLOW_DETAILS_PROMPT_VERSION = "1";

export const FLOW_DETAILS_FEATURE_NAME = "flow-details";

export const FLOW_DETAILS_ANSWER_DESCRIPTION = `{
  "steps": [                   // exactly one per step given, in the same order
    {
      "symbol": string,        // the function, method, component, handler or named query this step runs in, as the code names it: "loader", "RiskForm", "RiskRepository.findById"; "" if none
      "inputs": [              // 0–10: what the step receives (parameters, request body fields, props, route params, the session)
        { "name": string, "type": string, "description": string }   // type as the code writes it, "" if untyped; description max 15 words
      ],
      "calls": [               // 0–8, in order: what the step calls to do its work
        {
          "kind": "function" | "query" | "command" | "http" | "event" | "other",
          "name": string,      // "getRiskById", "UpdateRiskCommand", "SELECT from risks", "POST /api/risks"
          "description": string,   // max 20 words: what it does with the data
          "code": string       // max 6 lines copied exactly from the file as it is now; "" if nothing short fits
        }
      ],
      "output": { "name": string, "type": string, "description": string },   // what the step returns or renders; description max 20 words
      "sideEffects": string[], // 0–5, max 15 words each: writes, events, cache invalidation, redirects, logs that matter
      "errors": string[],      // 0–5, max 15 words each: what it throws or returns on failure, and when
      "handsOver": string      // max 20 words: what is passed to the next step, by name; "" for the last step
    }
  ]
}`;
