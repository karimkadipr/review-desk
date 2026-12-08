import { useQuery } from "@tanstack/react-query";
import { branchChangesResponseSchema } from "@reviewdesk/shared";
import { BRANCH_CHANGES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// Every file the branch changed, committed work included: what the branch-wide views can open a diff of.
export function useBranchChangesQuery(changesFingerprint: string | undefined) {
  return useQuery({
    queryKey: [...BRANCH_CHANGES_QUERY_KEY, changesFingerprint],
    queryFn: () => fetchFromApi("/api/branch/changes", branchChangesResponseSchema),
    enabled: changesFingerprint !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: (previousData) => previousData,
  });
}
