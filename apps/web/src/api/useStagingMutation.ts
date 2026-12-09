import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workingTreeChangesResponseSchema, type WorkingTreeChangesResponse } from "@reviewdesk/shared";
import { WORKING_TREE_CHANGES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

type StagingAction = "stage" | "unstage";

const STAGING_MUTATION_KEY = ["staging"];

// A click shows at once: the files are marked staged (or not) before Git answers, so review can go on without
// waiting. Quick clicks queue up on the server, and only the last answer replaces the list, as it includes them all.
export function useStagingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: STAGING_MUTATION_KEY,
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
    onMutate: async ({ stagingAction, paths }) => {
      // A read started before staging (on window focus, say) would land after it and undo it on screen.
      await queryClient.cancelQueries({ queryKey: WORKING_TREE_CHANGES_QUERY_KEY });
      const changedPaths = new Set(paths);
      queryClient.setQueryData<WorkingTreeChangesResponse>(WORKING_TREE_CHANGES_QUERY_KEY, (workingTreeChanges) =>
        workingTreeChanges && {
          ...workingTreeChanges,
          changedFiles: workingTreeChanges.changedFiles.map((changedFile) =>
            changedPaths.has(changedFile.path)
              ? { ...changedFile, stagingState: stagingAction === "stage" ? "staged" : "unstaged" }
              : changedFile,
          ),
        },
      );
    },
    onSuccess: (workingTreeChanges) => {
      // This one is still counted; an answer to an earlier click would undo the later ones shown already.
      if (queryClient.isMutating({ mutationKey: STAGING_MUTATION_KEY }) > 1) return;
      queryClient.setQueryData(WORKING_TREE_CHANGES_QUERY_KEY, workingTreeChanges);
    },
    // What was shown can't be trusted any more: read Git again.
    onError: () => queryClient.invalidateQueries({ queryKey: WORKING_TREE_CHANGES_QUERY_KEY }),
  });
}
