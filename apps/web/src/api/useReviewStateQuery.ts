import { useQuery } from "@tanstack/react-query";
import { reviewStateSchema } from "@reviewdesk/shared";
import { REVIEW_STATE_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

export function useReviewStateQuery() {
  return useQuery({
    queryKey: REVIEW_STATE_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/review-state", reviewStateSchema),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
