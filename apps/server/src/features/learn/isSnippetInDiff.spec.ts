import { describe, expect, it } from "vitest";
import { isSnippetInDiff } from "./isSnippetInDiff";

const diffText = `diff --git a/src/db/query.ts b/src/db/query.ts
@@ -1,3 +1,6 @@
 import { sql } from "./client";
-export const findUsers = () => sql\`select * from users\`;
+export const findActiveUsers = () =>
+  sql\`select * from users
+       where deleted_at is null\`;
+// partial index: users_active_idx
`;

describe("isSnippetInDiff", () => {
  it("finds lines copied without diff markers, ignoring indentation and spacing", () => {
    expect(isSnippetInDiff("export const findActiveUsers = () =>\nsql`select * from users\n  where   deleted_at is null`;", diffText)).toBe(true);
  });

  it("accepts lines copied with their markers, from context and deleted lines too", () => {
    expect(isSnippetInDiff(' import { sql } from "./client";\n-export const findUsers', diffText)).toBe(true);
  });

  it("allows skipped lines marked with an ellipsis, but not lines out of order", () => {
    expect(isSnippetInDiff('import { sql } from "./client";\n// ...\n// partial index: users_active_idx', diffText)).toBe(true);
    expect(isSnippetInDiff('// partial index: users_active_idx\nimport { sql } from "./client";', diffText)).toBe(false);
  });

  it("rejects a snippet with a line that isn't in the diff, and an empty snippet", () => {
    expect(isSnippetInDiff("export const findActiveUsers = () =>\ncreateIndex('users_active_idx');", diffText)).toBe(false);
    expect(isSnippetInDiff("\n  \n...", diffText)).toBe(false);
  });
});
