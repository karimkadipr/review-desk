import { useQuery } from "@tanstack/react-query";
import { redFlagsResponseSchema, sessionReportResponseSchema } from "@reviewdesk/shared";
import { RED_FLAGS_QUERY_KEY, SESSION_REPORT_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// The free scan of the branch's diff: read again whenever the branch or its changes differ.
export function useRedFlagsQuery(changesFingerprint: string | undefined) {
  return useQuery({
    queryKey: [...RED_FLAGS_QUERY_KEY, changesFingerprint],
    queryFn: () => fetchFromApi("/api/red-flags", redFlagsResponseSchema),
    enabled: changesFingerprint !== undefined,
    staleTime: Number.POSITIVE_INFINITY,
    placeholderData: (previousData) => previousData,
  });
}

// The agent's sessions grow while it works, even before a file changes, so this is also read again on focus.
export function useSessionReportQuery(changesFingerprint: string | undefined) {
  return useQuery({
    queryKey: [...SESSION_REPORT_QUERY_KEY, changesFingerprint],
    queryFn: () => fetchFromApi("/api/session-report", sessionReportResponseSchema),
    enabled: changesFingerprint !== undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    placeholderData: (previousData) => previousData,
  });
}
