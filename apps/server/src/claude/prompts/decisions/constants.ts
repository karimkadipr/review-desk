// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const DECISIONS_PROMPT_VERSION = "4";

export const DECISIONS_FEATURE_NAME = "decisions";

export const DECISION_OBJECT_DESCRIPTION = `{
  "id": string,              // a log entry's id unchanged; otherwise a short kebab-case id you choose, unique
  "title": string,           // max 8 words, e.g. "Invoice lines get their own table"
  "area": string,            // the feature or part of the work, e.g. "Invoice storage", "Risk assessment API"; decisions are grouped by it
  "situation": string,       // max 25 words, one sentence: what had to be solved ("We needed to ...")
  "chosen": string,          // max 20 words, one sentence: what was decided
  "reason": string,          // max 30 words, one or two sentences: why, in plain words
  "alternatives": [ { "option": string, "whyRejected": string } ],   // 0–3; whyRejected max 12 words, "" if no source says
  "produced": [              // 0–4: what the decision left in the code, most telling first
    {
      "kind": "table" | "migration" | "query" | "endpoint" | "function" | "component" | "type" | "config" | "job" | "other",
      "name": string,        // e.g. "invoice_lines table", "POST /api/invoices", "findOverdueInvoices()"
      "path": string,        // repository path of the file it is in
      "snippet": string      // max 15 lines copied exactly from that file as it is now (no diff markers); "" if none fits
    }
  ],
  "files": string[],         // repository paths the decision touched, exactly as written in the sources
  "risk": "low" | "medium" | "high",
  "source": "log" | "transcript" | "inferred",
  "evidence": string         // max 25 words copied exactly from the source (see the rules)
}`;
