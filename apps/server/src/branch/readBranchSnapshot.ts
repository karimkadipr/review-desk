import type { BranchComparison, BranchCommit } from "@reviewdesk/shared";
import { readCurrentBranchName } from "../git/openRepository";
import { readWorkingTreeChanges } from "../git/readWorkingTreeChanges";
import type { OpenedRepository, WorkingTreeChange } from "../git/types";
import { readSettings } from "../settings/settingsFile";
import { DEFAULT_BASE_BRANCH_CANDIDATES, MAXIMUM_LISTED_BRANCH_COMMITS, PREFERRED_REMOTE_NAME } from "./constants";

export type BranchSnapshot = {
  branchComparison: BranchComparison;
  // Every file that differs between where the branch left the base and the working tree: commits and uncommitted work.
  branchChanges: WorkingTreeChange[];
  // When the branch left the base; work from before it belongs to the base branch. null without a merge base.
  branchStartedAt: Date | null;
};

type ResolvedBaseRef = { baseRef: string; baseCommit: string };

// Local and remote branch names, without the remote prefix and without duplicates, for the settings picker.
export async function listBranchNames(repository: OpenedRepository) {
  if (!repository.hasCommits) return [];
  const refOutput = await repository.git.raw([
    "for-each-ref",
    "--format=%(refname)",
    "refs/heads",
    `refs/remotes/${PREFERRED_REMOTE_NAME}`,
  ]);
  const branchNames = refOutput
    .split("\n")
    .map((refName) => refName.trim())
    .filter((refName) => refName !== "" && !refName.endsWith("/HEAD"))
    .map((refName) => refName.replace(/^refs\/heads\//, "").replace(new RegExp(`^refs/remotes/${PREFERRED_REMOTE_NAME}/`), ""));
  return [...new Set(branchNames)].sort((firstName, secondName) => firstName.localeCompare(secondName));
}

// Full ref names only, so a branch name can never be read as a Git option or a revision expression.
async function resolveBaseRef(repository: OpenedRepository, branchName: string): Promise<ResolvedBaseRef | null> {
  if (!repository.hasCommits || branchName.startsWith("-")) return null;
  const candidateRefs = [
    [`refs/remotes/${PREFERRED_REMOTE_NAME}/${branchName}`, `${PREFERRED_REMOTE_NAME}/${branchName}`],
    [`refs/heads/${branchName}`, branchName],
    [`refs/remotes/${branchName}`, branchName],
  ] as const;
  for (const [fullRefName, shownRefName] of candidateRefs) {
    const commitOutput = await repository.git
      .raw(["rev-parse", "--verify", "--quiet", `${fullRefName}^{commit}`])
      .catch(() => "");
    if (commitOutput.trim()) return { baseRef: shownRefName, baseCommit: commitOutput.trim() };
  }
  return null;
}

export async function findDefaultBaseBranch(repository: OpenedRepository) {
  for (const candidateBranchName of DEFAULT_BASE_BRANCH_CANDIDATES) {
    if (await resolveBaseRef(repository, candidateBranchName)) return candidateBranchName;
  }
  return null;
}

async function listBranchCommits(repository: OpenedRepository, mergeBaseCommit: string): Promise<BranchCommit[]> {
  const logOutput = await repository.git.raw([
    "log",
    `--max-count=${MAXIMUM_LISTED_BRANCH_COMMITS}`,
    "--format=%H%x1f%s%x1f%cI",
    `${mergeBaseCommit}..HEAD`,
  ]);
  return logOutput
    .split("\n")
    .filter((logLine) => logLine.trim() !== "")
    .map((logLine) => {
      const [hash = "", subject = "", committedAt = ""] = logLine.split("\x1f");
      return { hash, subject, committedAt };
    });
}

async function readCommitTime(repository: OpenedRepository, commit: string) {
  const commitTime = new Date((await repository.git.raw(["show", "-s", "--format=%cI", commit])).trim());
  return Number.isNaN(commitTime.getTime()) ? null : commitTime;
}

// When work on the branch began: the fork point, or its first commit's author time when that is earlier (a rebased
// branch keeps its authoring times but forks from a newer commit). Session history is read from here.
async function readBranchStartTime(repository: OpenedRepository, mergeBaseCommit: string) {
  const [mergeBaseTime, authorTimesOutput] = await Promise.all([
    readCommitTime(repository, mergeBaseCommit),
    repository.git.raw(["log", `--max-count=${MAXIMUM_LISTED_BRANCH_COMMITS}`, "--format=%aI", `${mergeBaseCommit}..HEAD`]).catch(() => ""),
  ]);
  const startTimes = [
    ...(mergeBaseTime ? [mergeBaseTime.getTime()] : []),
    ...authorTimesOutput.split("\n").map((authorTime) => new Date(authorTime.trim()).getTime()).filter((time) => !Number.isNaN(time)),
  ];
  return startTimes.length === 0 ? null : new Date(Math.min(...startTimes));
}

async function readMergeBase(repository: OpenedRepository, baseCommit: string) {
  return (await repository.git.raw(["merge-base", baseCommit, "HEAD"]).catch(() => "")).trim();
}

// The first of the given base branches that this branch has commits beyond, with those commits.
async function findBaseWithBranchCommits(repository: OpenedRepository, candidateBranchNames: readonly string[]) {
  for (const candidateBranchName of candidateBranchNames) {
    const candidateRef = await resolveBaseRef(repository, candidateBranchName);
    if (!candidateRef) continue;
    const mergeBaseCommit = await readMergeBase(repository, candidateRef.baseCommit);
    if (!mergeBaseCommit) continue;
    const commits = await listBranchCommits(repository, mergeBaseCommit);
    if (commits.length > 0) return { baseBranch: candidateBranchName, baseRef: candidateRef.baseRef, mergeBaseCommit, commits };
  }
  return null;
}

// Compares the working tree with the commit where the current branch left the base branch, like a pull request
// that also counts uncommitted work. Without a usable base it falls back to the uncommitted changes, and says why.
export async function readBranchSnapshot(repository: OpenedRepository): Promise<BranchSnapshot> {
  const [settings, currentBranchName] = await Promise.all([
    readSettings(repository.repositoryRootPath),
    readCurrentBranchName(repository.git),
  ]);
  const baseBranch = settings.baseBranch ?? (await findDefaultBaseBranch(repository));
  const resolvedBaseRef = baseBranch === null ? null : await resolveBaseRef(repository, baseBranch);
  const comparisonFields = {
    currentBranchName,
    baseBranch,
    isBaseBranchFromSettings: settings.baseBranch !== null,
  };

  async function fallBackToUncommittedChanges(note: string): Promise<BranchSnapshot> {
    const branchChanges = await readWorkingTreeChanges(repository);
    return {
      branchComparison: {
        ...comparisonFields,
        baseRef: resolvedBaseRef?.baseRef ?? null,
        mergeBaseCommit: null,
        commits: [],
        changedFileCount: branchChanges.length,
        note,
      },
      branchChanges,
      branchStartedAt: null,
    };
  }

  if (!repository.hasCommits) return fallBackToUncommittedChanges("This repository has no commits yet, so only uncommitted changes are shown.");
  if (baseBranch === null) {
    return fallBackToUncommittedChanges(
      `No ${DEFAULT_BASE_BRANCH_CANDIDATES.join(", ")} branch was found, so only uncommitted changes are shown. Pick a base branch in Settings.`,
    );
  }
  if (resolvedBaseRef === null) {
    return fallBackToUncommittedChanges(`Branch "${baseBranch}" wasn't found, so only uncommitted changes are shown. Pick another base branch in Settings.`);
  }

  const mergeBaseCommit = await readMergeBase(repository, resolvedBaseRef.baseCommit);
  if (!mergeBaseCommit) {
    return fallBackToUncommittedChanges(`This branch shares no history with ${resolvedBaseRef.baseRef}, so only uncommitted changes are shown.`);
  }

  let comparedBaseBranch = baseBranch;
  let comparedBaseRef = resolvedBaseRef.baseRef;
  let comparedMergeBaseCommit = mergeBaseCommit;
  let commits = await listBranchCommits(repository, mergeBaseCommit);
  let note: string | null = null;
  if (commits.length === 0 && currentBranchName !== baseBranch) {
    if (settings.baseBranch !== null) {
      // A base the reviewer picked is kept even when it already holds every commit: the comparison is then the work
      // not committed yet, which is what they want to see.
      note = `${resolvedBaseRef.baseRef} already contains every commit of this branch, so only the uncommitted changes are shown.`;
    } else {
      // The automatic base already holds every commit of this branch: it was merged. Compared with it the branch looks
      // empty, so it is compared with the next usual base that doesn't hold it yet, where its work still shows.
      const otherBase = await findBaseWithBranchCommits(
        repository,
        DEFAULT_BASE_BRANCH_CANDIDATES.filter((candidateName) => candidateName !== baseBranch && candidateName !== currentBranchName),
      );
      if (otherBase) {
        comparedBaseBranch = otherBase.baseBranch;
        comparedBaseRef = otherBase.baseRef;
        comparedMergeBaseCommit = otherBase.mergeBaseCommit;
        commits = otherBase.commits;
        note = `${resolvedBaseRef.baseRef} already contains every commit of this branch (it was merged), so it is compared with ${otherBase.baseRef} instead. Pick a base branch to change this.`;
      } else {
        note = `This branch has no commits that ${resolvedBaseRef.baseRef} doesn't have, so only uncommitted changes are shown.`;
      }
    }
  }

  const [branchChanges, branchStartedAt] = await Promise.all([
    readWorkingTreeChanges({ ...repository, baseRevision: comparedMergeBaseCommit }),
    readBranchStartTime(repository, comparedMergeBaseCommit),
  ]);
  return {
    branchComparison: {
      ...comparisonFields,
      baseBranch: comparedBaseBranch,
      baseRef: comparedBaseRef,
      mergeBaseCommit: comparedMergeBaseCommit,
      commits,
      changedFileCount: branchChanges.length,
      note,
    },
    branchChanges,
    branchStartedAt,
  };
}
