import { useQuery } from "@tanstack/react-query";
import { fileDiffResponseSchema, type ChangedFile } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";

// Keyed by diff hash: an unchanged file keeps its cached diff across refreshes, a changed one refetches.
export function useFileDiffQuery(changedFile: ChangedFile) {
  return useQuery({
    queryKey: ["file-diff", changedFile.path, changedFile.diffHash],
    queryFn: () =>
      fetchFromApi(`/api/changes/file-diff?path=${encodeURIComponent(changedFile.path)}`, fileDiffResponseSchema),
    enabled: changedFile.diffKind === "text",
    staleTime: Number.POSITIVE_INFINITY,
  });
}
