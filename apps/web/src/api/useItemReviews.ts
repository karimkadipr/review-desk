import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  applyItemReviewUpdate,
  EMPTY_REVIEW_STATE,
  reviewStateSchema,
  type ItemReviewUpdate,
  type ReviewState,
} from "@reviewdesk/shared";
import {
  buildReviewItemKey,
  fingerprintReviewItem,
  type ItemReviewStatus,
  type ReviewItem,
} from "../review/reviewItems";
import { REVIEW_STATE_MUTATION_KEY, REVIEW_STATE_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

export type ItemReviews = {
  readStatus: (reviewItem: ReviewItem) => ItemReviewStatus;
  setReviewed: (reviewItem: ReviewItem, isReviewed: boolean) => void;
};

type UseItemReviewsInput = {
  branchName: string | undefined;
  reviewState: ReviewState | undefined;
  // Each file the branch changed with its diff hash; undefined until it has loaded.
  diffHashByPath: ReadonlyMap<string, string | null> | undefined;
};

// The Reviewed marks on decisions, flows, impacts and red flags, kept per branch in state.json. A mark holds the
// fingerprint of the item's files: when one of them changes, the item shows as changed rather than reviewed.
// Same pattern as the Learn settings: change the local state first, then let the server's reply confirm it.
export function useItemReviews({ branchName, reviewState, diffHashByPath }: UseItemReviewsInput) {
  const queryClient = useQueryClient();
  const itemReviewMutation = useMutation({
    mutationKey: REVIEW_STATE_MUTATION_KEY,
    mutationFn: (itemReviewUpdate: ItemReviewUpdate) =>
      fetchFromApi("/api/review-state/item", reviewStateSchema, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(itemReviewUpdate),
      }),
    onSuccess: (savedReviewState) => {
      if (queryClient.isMutating({ mutationKey: REVIEW_STATE_MUTATION_KEY }) === 1) {
        queryClient.setQueryData(REVIEW_STATE_QUERY_KEY, savedReviewState);
      }
    },
    onError: () => queryClient.invalidateQueries({ queryKey: REVIEW_STATE_QUERY_KEY }),
  });

  const fingerprintByKey = reviewState?.reviewedItemFingerprintByKey ?? {};

  const itemReviews: ItemReviews = {
    readStatus: (reviewItem) => {
      if (branchName === undefined) return "unreviewed";
      const itemKey = buildReviewItemKey(branchName, reviewItem);
      if (!Object.hasOwn(fingerprintByKey, itemKey)) return "unreviewed";
      // Until the branch's files have loaded there is nothing to compare with: the mark stands.
      if (diffHashByPath === undefined) return "reviewed";
      return fingerprintByKey[itemKey] === fingerprintReviewItem(reviewItem, diffHashByPath) ? "reviewed" : "changed";
    },
    setReviewed: (reviewItem, isReviewed) => {
      if (branchName === undefined) return;
      const itemReviewUpdate: ItemReviewUpdate = {
        itemKey: buildReviewItemKey(branchName, reviewItem),
        fingerprint: fingerprintReviewItem(reviewItem, diffHashByPath ?? new Map()),
        isReviewed,
      };
      queryClient.setQueryData<ReviewState>(REVIEW_STATE_QUERY_KEY, (currentReviewState) =>
        applyItemReviewUpdate(currentReviewState ?? EMPTY_REVIEW_STATE, itemReviewUpdate),
      );
      itemReviewMutation.mutate(itemReviewUpdate);
    },
  };

  return { itemReviews, itemReviewError: itemReviewMutation.error };
}
