import type { ChangeKind } from "@reviewdesk/shared";
import type { OpenedRepository, TrackedChange } from "./types";
import { withOnlyPaths } from "./withOnlyPaths";

type LineCounts = { additions: number; deletions: number; isBinary: boolean };

const CHANGE_KINDS_BY_STATUS_LETTER: Record<string, ChangeKind> = {
  A: "added",
  C: "added",
  M: "modified",
  D: "deleted",
  R: "renamed",
  T: "type-changed",
  U: "unmerged",
};

// onlyPaths limits the read to those files, for a quick re-read after staging them.
export async function listTrackedChanges(repository: OpenedRepository, onlyPaths?: readonly string[]): Promise<TrackedChange[]> {
  const [nameStatusOutput, numstatOutput] = await Promise.all([
    repository.git.raw(withOnlyPaths(["diff", "--name-status", "-z", "-M", repository.baseRevision], onlyPaths)),
    repository.git.raw(withOnlyPaths(["diff", "--numstat", "-z", "-M", repository.baseRevision], onlyPaths)),
  ]);
  const lineCountsByPath = parseNumstatOutput(numstatOutput);

  return parseNameStatusOutput(nameStatusOutput).map((nameStatusEntry) => {
    const lineCounts = lineCountsByPath.get(nameStatusEntry.path);
    return {
      ...nameStatusEntry,
      additions: lineCounts?.additions ?? 0,
      deletions: lineCounts?.deletions ?? 0,
      isBinary: lineCounts?.isBinary ?? false,
    };
  });
}

// -z format: "M\0path\0", or "R086\0oldPath\0newPath\0" for renames and copies.
function parseNameStatusOutput(nameStatusOutput: string) {
  const tokens = nameStatusOutput.split("\0");
  const nameStatusEntries: Pick<TrackedChange, "path" | "previousPath" | "changeKind">[] = [];
  let tokenIndex = 0;
  while (tokenIndex < tokens.length) {
    const statusToken = tokens[tokenIndex];
    if (!statusToken) break;
    const statusLetter = statusToken.charAt(0);
    const changeKind = CHANGE_KINDS_BY_STATUS_LETTER[statusLetter] ?? "modified";
    const hasTwoPaths = statusLetter === "R" || statusLetter === "C";
    if (hasTwoPaths) {
      nameStatusEntries.push({
        previousPath: tokens[tokenIndex + 1] ?? null,
        path: tokens[tokenIndex + 2] ?? "",
        changeKind,
      });
      tokenIndex += 3;
    } else {
      nameStatusEntries.push({ previousPath: null, path: tokens[tokenIndex + 1] ?? "", changeKind });
      tokenIndex += 2;
    }
  }
  return nameStatusEntries;
}

// -z format: "adds\tdels\tpath\0", or "adds\tdels\t\0oldPath\0newPath\0" for renames; "-" counts mean binary.
function parseNumstatOutput(numstatOutput: string) {
  const tokens = numstatOutput.split("\0");
  const lineCountsByPath = new Map<string, LineCounts>();
  let tokenIndex = 0;
  while (tokenIndex < tokens.length) {
    const countsToken = tokens[tokenIndex];
    if (!countsToken) break;
    const [additionsField = "0", deletionsField = "0", inlinePath = ""] = countsToken.split("\t");
    const isRename = inlinePath === "";
    const filePath = isRename ? (tokens[tokenIndex + 2] ?? "") : inlinePath;
    const isBinary = additionsField === "-";
    lineCountsByPath.set(filePath, {
      additions: isBinary ? 0 : Number(additionsField),
      deletions: isBinary ? 0 : Number(deletionsField),
      isBinary,
    });
    tokenIndex += isRename ? 3 : 1;
  }
  return lineCountsByPath;
}
