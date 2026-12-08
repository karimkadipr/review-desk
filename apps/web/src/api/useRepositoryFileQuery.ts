import { useQuery } from "@tanstack/react-query";
import { repositoryFileResponseSchema } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";

// A whole file as it is on disk now. Read again when the window regains focus, as the file may have been edited.
export function useRepositoryFileQuery(filePath: string) {
  return useQuery({
    queryKey: ["repository-file", filePath],
    queryFn: () => fetchFromApi(`/api/file?path=${encodeURIComponent(filePath)}`, repositoryFileResponseSchema),
    refetchOnWindowFocus: true,
  });
}
