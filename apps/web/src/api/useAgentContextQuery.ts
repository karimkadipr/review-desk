import { useQuery } from "@tanstack/react-query";
import { agentContextResponseSchema } from "@reviewdesk/shared";
import { AGENT_CONTEXT_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// Read again whenever the branch or the changes differ, so it always describes the files on screen. Keyed by what
// changed, not when the changes were read: coming back to the app with nothing new costs nothing.
export function useAgentContextQuery(changesFingerprint: string | undefined) {
  return useQuery({
    queryKey: [...AGENT_CONTEXT_QUERY_KEY, changesFingerprint],
    queryFn: () =>
      fetchFromApi("/api/agent-context", agentContextResponseSchema),
    enabled: changesFingerprint !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: (previousData) => previousData,
  });
}
