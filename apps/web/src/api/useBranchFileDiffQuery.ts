import { useQuery } from "@tanstack/react-query";
import { fileDiffResponseSchema, type BranchChangedFile } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";

// One file's diff since the branch left its base. Keyed by diff hash, like the uncommitted diff.
export function useBranchFileDiffQuery(branchChangedFile: BranchChangedFile) {
  return useQuery({
    queryKey: ["branch-file-diff", branchChangedFile.path, branchChangedFile.diffHash],
    queryFn: () =>
      fetchFromApi(`/api/branch/file-diff?path=${encodeURIComponent(branchChangedFile.path)}`, fileDiffResponseSchema),
    enabled: branchChangedFile.diffKind === "text",
    staleTime: Number.POSITIVE_INFINITY,
  });
}
