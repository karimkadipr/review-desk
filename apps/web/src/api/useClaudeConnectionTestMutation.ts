import { useMutation } from "@tanstack/react-query";
import { claudeConnectionTestResponseSchema } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";

export function useClaudeConnectionTestMutation() {
  return useMutation({
    mutationFn: () =>
      fetchFromApi("/api/claude/connection-test", claudeConnectionTestResponseSchema, { method: "POST" }),
  });
}
