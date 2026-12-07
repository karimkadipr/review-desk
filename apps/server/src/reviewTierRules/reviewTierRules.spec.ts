import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createReviewTierMatcher } from "./createReviewTierMatcher";
import { loadReviewTierRules } from "./loadReviewTierRules";
import { ReviewTierRulesError } from "./ReviewTierRulesError";

describe("loadReviewTierRules", () => {
  let repositoryRootPath: string;

  beforeEach(async () => {
    repositoryRootPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-rules-"));
  });

  afterEach(async () => {
    await rm(repositoryRootPath, { recursive: true, force: true });
  });

  async function writeRulesFile(rulesFileText: string) {
    await writeFile(path.join(repositoryRootPath, ".review-tiers.yml"), rulesFileText);
  }

  it("returns empty rules when the file does not exist", async () => {
    expect(await loadReviewTierRules(repositoryRootPath)).toEqual({ alwaysHighPatterns: [], alwaysLowPatterns: [] });
  });

  it("reads both lists, and tolerates an empty file or an empty list", async () => {
    await writeRulesFile('always_high:\n  - "src/auth/**"\nalways_low:\n  - "**/*.lock"\n  - pnpm-lock.yaml\n');
    expect(await loadReviewTierRules(repositoryRootPath)).toEqual({
      alwaysHighPatterns: ["src/auth/**"],
      alwaysLowPatterns: ["**/*.lock", "pnpm-lock.yaml"],
    });

    await writeRulesFile("");
    expect(await loadReviewTierRules(repositoryRootPath)).toEqual({ alwaysHighPatterns: [], alwaysLowPatterns: [] });

    await writeRulesFile("always_high:\n");
    expect(await loadReviewTierRules(repositoryRootPath)).toEqual({ alwaysHighPatterns: [], alwaysLowPatterns: [] });
  });

  it("rejects broken YAML, unknown keys and non-list values with a readable error", async () => {
    await writeRulesFile("always_high: [unclosed\n");
    await expect(loadReviewTierRules(repositoryRootPath)).rejects.toThrow(/not valid YAML/);

    await writeRulesFile('always_hihg:\n  - "src/**"\n');
    await expect(loadReviewTierRules(repositoryRootPath)).rejects.toThrow(ReviewTierRulesError);

    await writeRulesFile('always_low: "**/*.lock"\n');
    await expect(loadReviewTierRules(repositoryRootPath)).rejects.toThrow(/always_low/);
  });
});

describe("createReviewTierMatcher", () => {
  const findReviewTier = createReviewTierMatcher({
    alwaysHighPatterns: ["src/auth/**", "**/migrations/**"],
    alwaysLowPatterns: ["**/*.lock", "pnpm-lock.yaml", "src/generated/**", "**/migrations/*.snap"],
  });

  it("matches globs, including dotfiles and root-only patterns", () => {
    expect(findReviewTier({ path: "src/auth/session.ts", previousPath: null })).toBe("always-high");
    expect(findReviewTier({ path: "db/migrations/001_init.sql", previousPath: null })).toBe("always-high");
    expect(findReviewTier({ path: "src/auth/.hidden/token.ts", previousPath: null })).toBe("always-high");
    expect(findReviewTier({ path: "pnpm-lock.yaml", previousPath: null })).toBe("always-low");
    expect(findReviewTier({ path: "apps/web/pnpm-lock.yaml", previousPath: null })).toBeNull();
    expect(findReviewTier({ path: "packages/cli/Cargo.lock", previousPath: null })).toBe("always-low");
    expect(findReviewTier({ path: "src/payments/charge.ts", previousPath: null })).toBeNull();
  });

  it("prefers always-high when a path matches both lists", () => {
    expect(findReviewTier({ path: "db/migrations/001.snap", previousPath: null })).toBe("always-high");
  });

  it("is high when either side of a rename is high, and low only when both sides are low", () => {
    expect(findReviewTier({ path: "src/session.ts", previousPath: "src/auth/session.ts" })).toBe("always-high");
    expect(findReviewTier({ path: "src/payments/client.ts", previousPath: "src/generated/client.ts" })).toBeNull();
    expect(findReviewTier({ path: "src/generated/v2/client.ts", previousPath: "src/generated/client.ts" })).toBe(
      "always-low",
    );
  });

  it("matches nothing with empty rules", () => {
    const findTierWithoutRules = createReviewTierMatcher({ alwaysHighPatterns: [], alwaysLowPatterns: [] });
    expect(findTierWithoutRules({ path: "src/auth/session.ts", previousPath: null })).toBeNull();
  });
});
