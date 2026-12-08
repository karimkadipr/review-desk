import { useQuery } from "@tanstack/react-query";
import { workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { WORKING_TREE_CHANGES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// Git is re-read when the user comes back to the app (a branch switch or an edit made elsewhere) and on Refresh,
// never on a timer.
export function useWorkingTreeChangesQuery() {
  return useQuery({
    queryKey: WORKING_TREE_CHANGES_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/changes", workingTreeChangesResponseSchema),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: "always",
  });
}
