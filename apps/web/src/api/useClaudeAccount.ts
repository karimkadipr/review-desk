import { useQuery, useQueryClient } from "@tanstack/react-query";
import { claudeAccountResponseSchema } from "@reviewdesk/shared";
import { CLAUDE_ACCOUNT_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// The Claude account every run is billed to. Read again on focus, as the developer may switch accounts in a terminal.
export function useClaudeAccount() {
  const queryClient = useQueryClient();
  const claudeAccountQuery = useQuery({
    queryKey: CLAUDE_ACCOUNT_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/claude/account", claudeAccountResponseSchema),
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
  // Skips the server's one-minute cache: for "Check again" after signing in or switching.
  async function recheckClaudeAccount() {
    const claudeAccount = await fetchFromApi("/api/claude/account?refresh=1", claudeAccountResponseSchema);
    queryClient.setQueryData(CLAUDE_ACCOUNT_QUERY_KEY, claudeAccount);
  }
  return { claudeAccountQuery, recheckClaudeAccount };
}
