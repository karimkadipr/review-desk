import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { triageRulesSchema } from "@reviewdesk/shared";
import { TRIAGE_RULES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// The reviewer's own scoring rules for this repository, kept in its .reviewdesk folder.
export function useTriageRules() {
  const queryClient = useQueryClient();
  const triageRulesQuery = useQuery({
    queryKey: TRIAGE_RULES_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/triage-rules", triageRulesSchema),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const triageRulesMutation = useMutation({
    mutationFn: (rulesText: string) =>
      fetchFromApi("/api/triage-rules", triageRulesSchema, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rulesText }),
      }),
    onSuccess: (savedTriageRules) => queryClient.setQueryData(TRIAGE_RULES_QUERY_KEY, savedTriageRules),
  });
  return { triageRulesQuery, triageRulesMutation };
}
