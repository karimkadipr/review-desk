import type { Claim, DataFlow, Decision, Impact, RedFlag } from "@reviewdesk/shared";

export type ReviewItemKind = "decision" | "flow" | "impact" | "redFlag" | "claim";

// Something the reviewer can mark reviewed: what identifies it across runs, and the files whose diffs it is about.
// A new run gives new ids, so an item is recognised by its title (or, for a red flag, where it is and what it says).
export type ReviewItem = {
  kind: ReviewItemKind;
  identity: string;
  filePaths: readonly string[];
};

export type ItemReviewStatus = "unreviewed" | "reviewed" | "changed";

export function decisionReviewItem(decision: Decision): ReviewItem {
  return {
    kind: "decision",
    identity: decision.title,
    filePaths: [...decision.files, ...decision.produced.map((producedArtifact) => producedArtifact.path)],
  };
}

export function flowReviewItem(flow: DataFlow): ReviewItem {
  return { kind: "flow", identity: flow.name, filePaths: flow.steps.map((flowStep) => flowStep.path) };
}

export function impactReviewItem(impact: Impact): ReviewItem {
  return {
    kind: "impact",
    identity: impact.title,
    filePaths: [...impact.paths, ...impact.dependents.map((dependent) => dependent.path)],
  };
}

export function redFlagReviewItem(redFlag: RedFlag): ReviewItem {
  return { kind: "redFlag", identity: `${redFlag.kind} ${redFlag.path} ${redFlag.excerpt.trim()}`, filePaths: [redFlag.path] };
}

export function claimReviewItem(claim: Claim): ReviewItem {
  return { kind: "claim", identity: claim.claim, filePaths: claim.paths };
}

// Readable in state.json, and unambiguous whatever the branch name or title contains.
export function buildReviewItemKey(branchName: string, { kind, identity }: ReviewItem) {
  return JSON.stringify([branchName, kind, identity.trim().toLowerCase()]);
}

// A short hash of the item's files and their current diffs: equal while none of them changed. Files the branch
// didn't change count with an empty hash, so they never make an item look changed.
export function fingerprintReviewItem(
  { filePaths }: ReviewItem,
  diffHashByPath: ReadonlyMap<string, string | null | undefined>,
) {
  const fileLines = [...new Set(filePaths.filter((filePath) => filePath !== ""))]
    .sort()
    .map((filePath) => `${filePath}:${diffHashByPath.get(filePath) ?? ""}`);
  let hash = 0x811c9dc5;
  for (const character of fileLines.join("\n")) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
