export type ReviewTierRules = {
  alwaysHighPatterns: string[];
  alwaysLowPatterns: string[];
};

export type ReviewTier = "always-high" | "always-low";
