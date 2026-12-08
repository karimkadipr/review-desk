import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { WORKING_TREE_CHANGES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

type StagingAction = "stage" | "unstage";

// The server answers with a fresh read of the working tree, which replaces the sidebar's list directly.
export function useStagingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      stagingAction,
      paths,
    }: {
      stagingAction: StagingAction;
      paths: readonly string[];
    }) =>
      fetchFromApi(
        `/api/changes/${stagingAction}`,
        workingTreeChangesResponseSchema,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths }),
        },
      ),
    // A read started before staging (on window focus, say) would land after it and undo it on screen.
    onMutate: () => queryClient.cancelQueries({ queryKey: WORKING_TREE_CHANGES_QUERY_KEY }),
    onSuccess: (workingTreeChanges) =>
      queryClient.setQueryData(
        WORKING_TREE_CHANGES_QUERY_KEY,
        workingTreeChanges,
      ),
  });
}
