// Part of the cache key: bump it whenever the prompt text or the response schema changes.
export const REVIEW_BATCHES_PROMPT_VERSION = "2";

export const REVIEW_BATCHES_FEATURE_NAME = "review-batches";

export const REVIEW_BATCHES_ANSWER_DESCRIPTION = `{
  "sections": [                 // the parts of the product the change touches, e.g. "Team section", "Billing"; in the order they were asked for
    {
      "title": string,          // max 5 words, as a user of the product would name that part
      "batches": [              // the small features built in that section, in the order they were asked for
        {
          "title": string,      // max 6 words, what the feature lets someone do: "Create a team role", "Delete a team role"
          "summary": string,    // one sentence, max 30 words: what this feature does, end to end
          "requestIds": string[],   // the requests (R1, R2, ...) that asked for it; [] if none fits
          "files": [            // every file that carries part of this feature, in reading order: the order things happen when the feature runs
            {
              "path": string,   // exactly as given in <files>
              "role": string    // max 16 words: what happens in this file for this feature, and what it hands to the next file, e.g. "The form checks the answers and posts them to the API"
            }
          ]
        }
      ]
    }
  ]
}`;

export const REVIEW_BATCHES_GUIDE = `How to split the change:
- A batch is one feature a reviewer can check in about ten minutes: one thing a user or another part of the system can now do, such as "Create a team role" or "Delete a team role". Aim for 2 to 8 files a batch. A feature with more files can be split by step (its database change, its API, its screen) if each part still makes sense alone.
- The requests are the strongest signal: what was asked in one request usually forms one batch or one section. Files edited for the same request, and files that import each other, usually belong together.
- Put every changed file in at least one batch. A file may be in several batches when it carries part of each, such as a router that registers several endpoints, a shared types file or a translations file. Don't add a file to a batch it does nothing for.
- Order a batch's files so the reviewer can follow what happens, step by step, as the feature runs. Start where it begins (the screen or button the user uses, the endpoint called, the job or command that starts it), then follow each call to the file it reaches: client call, endpoint, server logic, data access, then the schema or migration it relies on. A file the others all depend on (shared types, a migration) comes at the step where it is first needed. Tests come last, in the same order as the code they test. Each role line then reads as the next step of that story.
- Lockfiles, generated files, formatting-only changes and configuration that serves the whole change go in a last section named "Housekeeping", unless they clearly belong to one feature.
- Name sections and batches in the words of the product, not the code: "Team section", not "teams module".`;
