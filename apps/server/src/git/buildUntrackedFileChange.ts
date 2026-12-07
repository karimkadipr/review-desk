import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { BINARY_DETECTION_BYTE_COUNT, MAXIMUM_UNTRACKED_FILE_BYTES } from "./constants";
import { hashContent } from "./hashContent";
import type { WorkingTreeChangeBeforeStaging } from "./types";

export async function buildUntrackedFileChange(
  repositoryRootPath: string,
  filePath: string,
): Promise<WorkingTreeChangeBeforeStaging> {
  const untrackedFileChange = {
    path: filePath,
    previousPath: null,
    changeKind: "untracked",
    additions: 0,
    deletions: 0,
  } as const;
  const absoluteFilePath = path.join(repositoryRootPath, filePath);

  const fileStats = await stat(absoluteFilePath).catch(() => undefined);
  if (!fileStats) {
    return { ...untrackedFileChange, diffKind: "unreadable", diffHash: null, diffText: null };
  }
  if (fileStats.size > MAXIMUM_UNTRACKED_FILE_BYTES) {
    return {
      ...untrackedFileChange,
      diffKind: "too-large",
      diffHash: hashContent(`${fileStats.size}:${fileStats.mtimeMs}`),
      diffText: null,
    };
  }

  const fileContent = await readFile(absoluteFilePath).catch(() => undefined);
  if (!fileContent) {
    return { ...untrackedFileChange, diffKind: "unreadable", diffHash: null, diffText: null };
  }
  if (fileContent.subarray(0, BINARY_DETECTION_BYTE_COUNT).includes(0)) {
    return { ...untrackedFileChange, diffKind: "binary", diffHash: hashContent(fileContent), diffText: null };
  }

  const { diffText, addedLineCount } = buildNewFileDiffText(filePath, fileContent.toString("utf8"));
  return {
    ...untrackedFileChange,
    additions: addedLineCount,
    diffKind: "text",
    diffHash: hashContent(diffText),
    diffText,
  };
}

// Same shape git prints for a newly added file, so the UI renders tracked and untracked files alike.
function buildNewFileDiffText(filePath: string, fileText: string) {
  const headerLines = [`diff --git a/${filePath} b/${filePath}`, "new file mode 100644", "--- /dev/null", `+++ b/${filePath}`];
  if (fileText === "") {
    return { diffText: `${headerLines.join("\n")}\n`, addedLineCount: 0 };
  }

  const hasTrailingNewline = fileText.endsWith("\n");
  const contentLines = (hasTrailingNewline ? fileText.slice(0, -1) : fileText).split("\n");
  const diffLines = [
    ...headerLines,
    `@@ -0,0 +1,${contentLines.length} @@`,
    ...contentLines.map((contentLine) => `+${contentLine}`),
    ...(hasTrailingNewline ? [] : ["\\ No newline at end of file"]),
  ];
  return { diffText: `${diffLines.join("\n")}\n`, addedLineCount: contentLines.length };
}
