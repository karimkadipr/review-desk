import { describe, expect, it } from "vitest";
import { buildLearnBatchPrompt, type LearnPromptFile } from "./buildLearnBatchPrompt";
import { buildLearnMergePrompt } from "./buildLearnMergePrompt";
import { NO_SKILL_LEVEL_TEXT } from "./constants";

const queryFile: LearnPromptFile = {
  path: "src/db/query.ts",
  previousPath: null,
  changeKind: "modified",
  additions: 1,
  deletions: 0,
  diffText: "@@ -1 +1 @@\n+create index users_active_idx on users (id) where deleted_at is null;",
  isDiffTruncated: false,
  originalDiffCharacterCount: 70,
};

const manifestFile: LearnPromptFile = { ...queryFile, path: "package.json", diffText: '@@ -1 +1 @@\n+    "zod": "4"\n' };

describe("buildLearnBatchPrompt", () => {
  it("puts the reader's experience, the manifests and the files in separate sections", () => {
    const prompt = buildLearnBatchPrompt({
      promptFiles: [queryFile],
      manifestFiles: [manifestFile],
      learnSkillLevel: "  Strong in TypeScript, new to Postgres internals. ",
    });

    expect(prompt).toContain("<reader-experience>\nStrong in TypeScript, new to Postgres internals.\n</reader-experience>");
    expect(prompt).toContain('<dependency-manifests>\n--- FILE: package.json (modified, +1 -0) ---\n@@ -1 +1 @@\n+    "zod": "4"\n</dependency-manifests>');
    expect(prompt).toContain("<files>\n--- FILE: src/db/query.ts (modified, +1 -0) ---\n");
    expect(prompt).toContain("Never write URLs or links");
  });

  it("says so when there is no skill level, manifest or other file", () => {
    const prompt = buildLearnBatchPrompt({ promptFiles: [], manifestFiles: [], learnSkillLevel: "" });

    expect(prompt).toContain(NO_SKILL_LEVEL_TEXT);
    expect(prompt).toContain("(no dependency manifest changed)");
    expect(prompt).toContain("(only the dependency manifests above changed)");
  });
});

describe("buildLearnMergePrompt", () => {
  it("lists the known topics and the items, and forbids editing snippets", () => {
    const prompt = buildLearnMergePrompt({
      learnItemAnswers: [],
      knownLearnTopics: [{ id: "a", title: "Postgres partial indexes", kind: "database" }],
      learnSkillLevel: "",
    });

    expect(prompt).toContain("<known-topics>\n- Postgres partial indexes (database)\n</known-topics>");
    expect(prompt).toContain("<items>\n[]\n</items>");
    expect(prompt).toContain("never edit a snippet or a path");
  });
});
