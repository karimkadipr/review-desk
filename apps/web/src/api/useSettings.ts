import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsResponseSchema, type ReviewdeskSettings } from "@reviewdesk/shared";
import { SETTINGS_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";

// The repository's Reviewdesk settings, and the branch comparison they lead to.
export function useSettings() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: () => fetchFromApi("/api/settings", settingsResponseSchema),
    // Branches made or switched outside the app show up in the picker and the comparison line.
    refetchOnWindowFocus: true,
  });
  const settingsMutation = useMutation({
    mutationFn: (settings: ReviewdeskSettings) =>
      fetchFromApi("/api/settings", settingsResponseSchema, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(settings),
      }),
    onSuccess: (settingsResponse) => queryClient.setQueryData(SETTINGS_QUERY_KEY, settingsResponse),
  });
  return { settingsQuery, settingsMutation };
}
