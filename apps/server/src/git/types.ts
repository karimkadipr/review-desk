import type { SimpleGit } from "simple-git";
import type { ChangedFile, ChangeKind } from "@reviewdesk/shared";

export type OpenedRepository = {
  git: SimpleGit;
  repositoryRootPath: string;
  repositoryName: string;
  branchName: string;
  hasCommits: boolean;
  baseRevision: string;
};

export type TrackedChange = {
  path: string;
  previousPath: string | null;
  changeKind: ChangeKind;
  additions: number;
  deletions: number;
  isBinary: boolean;
};

export type WorkingTreeChange = ChangedFile & {
  diffText: string | null;
};

export type WorkingTreeSnapshot = {
  repository: OpenedRepository;
  workingTreeChanges: WorkingTreeChange[];
};

// Built per file first; the staging state is added once the index has been read for every file.
export type WorkingTreeChangeBeforeStaging = Omit<WorkingTreeChange, "stagingState">;
