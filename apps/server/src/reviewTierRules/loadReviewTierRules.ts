import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { REVIEW_TIER_RULES_FILE_NAME, reviewTierRulesFileSchema } from "./constants";
import { ReviewTierRulesError } from "./ReviewTierRulesError";
import type { ReviewTierRules } from "./types";

export async function loadReviewTierRules(repositoryRootPath: string): Promise<ReviewTierRules> {
  const rulesFilePath = path.join(repositoryRootPath, REVIEW_TIER_RULES_FILE_NAME);

  const rulesFileText = await readFile(rulesFilePath, "utf8").catch((readError: NodeJS.ErrnoException) => {
    if (readError.code === "ENOENT") {
      return null;
    }
    throw readError;
  });
  if (rulesFileText === null) {
    return { alwaysHighPatterns: [], alwaysLowPatterns: [] };
  }

  let parsedYaml: unknown;
  try {
    parsedYaml = parseYaml(rulesFileText);
  } catch (yamlError) {
    throw new ReviewTierRulesError(
      `${REVIEW_TIER_RULES_FILE_NAME} is not valid YAML: ${(yamlError as Error).message}`,
    );
  }

  const rulesFileValidation = reviewTierRulesFileSchema.safeParse(parsedYaml ?? {});
  if (!rulesFileValidation.success) {
    throw new ReviewTierRulesError(
      `${REVIEW_TIER_RULES_FILE_NAME} should only have "always_high" and "always_low" lists of glob patterns:\n${z.prettifyError(rulesFileValidation.error)}`,
    );
  }

  return {
    alwaysHighPatterns: rulesFileValidation.data.always_high ?? [],
    alwaysLowPatterns: rulesFileValidation.data.always_low ?? [],
  };
}
