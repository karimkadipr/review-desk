import { useMutation, useQueryClient } from "@tanstack/react-query";
import { applyFileReviewUpdate, EMPTY_REVIEW_STATE, reviewStateSchema, type FileReviewUpdate, type ReviewState } from "@reviewdesk/shared";
import { REVIEW_STATE_MUTATION_KEY, REVIEW_STATE_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

export function useFileReviewUpdate() {
  const queryClient = useQueryClient();
  const fileReviewMutation = useMutation({
    mutationKey: REVIEW_STATE_MUTATION_KEY,
    mutationFn: (fileReviewUpdate: FileReviewUpdate) =>
      fetchFromApi("/api/review-state/file", reviewStateSchema, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(fileReviewUpdate),
      }),
    // The server's answer replaces the local tick only when no other click is still on its way.
    onSuccess: (savedReviewState) => {
      if (queryClient.isMutating({ mutationKey: REVIEW_STATE_MUTATION_KEY }) === 1) {
        queryClient.setQueryData(REVIEW_STATE_QUERY_KEY, savedReviewState);
      }
    },
    onError: () => queryClient.invalidateQueries({ queryKey: REVIEW_STATE_QUERY_KEY }),
  });

  // Set here rather than in onMutate, which runs a few awaits later: long enough for the checkbox to bounce back.
  function updateFileReview(fileReviewUpdate: FileReviewUpdate) {
    queryClient.setQueryData<ReviewState>(REVIEW_STATE_QUERY_KEY, (currentReviewState) =>
      applyFileReviewUpdate(currentReviewState ?? EMPTY_REVIEW_STATE, fileReviewUpdate),
    );
    fileReviewMutation.mutate(fileReviewUpdate);
  }

  return { updateFileReview, fileReviewError: fileReviewMutation.error };
}
