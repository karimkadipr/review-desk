import { useMutation, useQuery } from "@tanstack/react-query";
import {
  folderListingResponseSchema,
  repositoryResponseSchema,
} from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";

export function useRepositoryQuery() {
  return useQuery({
    queryKey: ["repository"],
    queryFn: () => fetchFromApi("/api/repository", repositoryResponseSchema),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

// Without a folder path the server opens the folder holding the current repository.
export function useFolderListingQuery(
  folderPath: string | undefined,
  isEnabled: boolean,
) {
  return useQuery({
    queryKey: ["folder-listing", folderPath ?? ""],
    queryFn: () =>
      fetchFromApi(
        folderPath === undefined
          ? "/api/folders"
          : `/api/folders?path=${encodeURIComponent(folderPath)}`,
        folderListingResponseSchema,
      ),
    enabled: isEnabled,
    staleTime: 0,
  });
}

// Every run result and diff on the page belongs to the old repository, so a successful switch reloads the page.
export function useRepositorySwitchMutation() {
  return useMutation({
    mutationFn: (repositoryPath: string) =>
      fetchFromApi("/api/repository", repositoryResponseSchema, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryPath }),
      }),
    onSuccess: () => window.location.reload(),
  });
}
