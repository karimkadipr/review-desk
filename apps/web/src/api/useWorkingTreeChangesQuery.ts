import { useQuery } from "@tanstack/react-query";
import { workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { WORKING_TREE_CHANGES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// Git is only re-read when the user presses Refresh (refetch), never in the background.
export function useWorkingTreeChangesQuery() {
  return useQuery({
    queryKey: WORKING_TREE_CHANGES_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/changes", workingTreeChangesResponseSchema),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
