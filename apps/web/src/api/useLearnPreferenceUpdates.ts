import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  applyKnownLearnTopicUpdate,
  EMPTY_REVIEW_STATE,
  reviewStateSchema,
  type KnownLearnTopicUpdate,
  type ReviewState,
} from "@reviewdesk/shared";
import { REVIEW_STATE_MUTATION_KEY, REVIEW_STATE_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

type LearnPreferenceRequest = {
  url: string;
  requestBody: unknown;
};

// Same pattern as the Reviewed ticks: change the local state first, then let the server's reply confirm it.
export function useLearnPreferenceUpdates() {
  const queryClient = useQueryClient();
  const learnPreferenceMutation = useMutation({
    mutationKey: REVIEW_STATE_MUTATION_KEY,
    mutationFn: ({ url, requestBody }: LearnPreferenceRequest) =>
      fetchFromApi(url, reviewStateSchema, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(requestBody),
      }),
    onSuccess: (savedReviewState) => {
      if (queryClient.isMutating({ mutationKey: REVIEW_STATE_MUTATION_KEY }) === 1) {
        queryClient.setQueryData(REVIEW_STATE_QUERY_KEY, savedReviewState);
      }
    },
    onError: () => queryClient.invalidateQueries({ queryKey: REVIEW_STATE_QUERY_KEY }),
  });

  function updateLocalReviewState(applyUpdate: (reviewState: ReviewState) => ReviewState) {
    queryClient.setQueryData<ReviewState>(REVIEW_STATE_QUERY_KEY, (currentReviewState) =>
      applyUpdate(currentReviewState ?? EMPTY_REVIEW_STATE),
    );
  }

  function updateKnownLearnTopic(knownLearnTopicUpdate: KnownLearnTopicUpdate) {
    updateLocalReviewState((reviewState) => applyKnownLearnTopicUpdate(reviewState, knownLearnTopicUpdate));
    learnPreferenceMutation.mutate({ url: "/api/review-state/known-learn-topic", requestBody: knownLearnTopicUpdate });
  }

  function updateLearnSkillLevel(learnSkillLevel: string) {
    updateLocalReviewState((reviewState) => ({ ...reviewState, learnSkillLevel: learnSkillLevel.trim() }));
    learnPreferenceMutation.mutate({ url: "/api/review-state/learn-skill-level", requestBody: { learnSkillLevel } });
  }

  return { updateKnownLearnTopic, updateLearnSkillLevel, learnPreferenceError: learnPreferenceMutation.error };
}
