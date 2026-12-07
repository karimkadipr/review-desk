import path from "node:path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  repositorySwitchRequestSchema,
  type ApiErrorResponse,
  type FolderListingResponse,
  type RepositoryResponse,
} from "@reviewdesk/shared";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import type { RecentRepositoryStore } from "../repositoryPicker/createRecentRepositoryStore";
import { listFolder } from "../repositoryPicker/listFolder";
import { resolveRequestedFolderPath } from "../repositoryPicker/resolveRequestedFolderPath";

type RegisterRepositoryRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  recentRepositoryStore: RecentRepositoryStore;
};

const folderListingQuerySchema = z.object({ path: z.string().optional() });

export function registerRepositoryRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, recentRepositoryStore }: RegisterRepositoryRoutesOptions,
) {
  server.get(
    "/api/repository",
    async (): Promise<RepositoryResponse> => ({
      repositoryPath: workingTreeSnapshotStore.readRepositoryPath(),
      recentRepositoryPaths: await recentRepositoryStore.readRecentRepositoryPaths(),
    }),
  );

  // The page reloads its data after a switch; runs already streaming keep the snapshot they started with.
  server.post("/api/repository", async (request, reply): Promise<RepositoryResponse | ApiErrorResponse> => {
    const parsedBody = repositorySwitchRequestSchema.safeParse(request.body);
    if (!parsedBody.success) return reply.code(400).send({ message: z.prettifyError(parsedBody.error) });

    const repositoryPath = await workingTreeSnapshotStore.switchRepository(
      resolveRequestedFolderPath(parsedBody.data.repositoryPath),
    );
    // The recent list is a convenience: failing to save it must not undo a switch that worked.
    const recentRepositoryPaths = await recentRepositoryStore.rememberRepositoryPath(repositoryPath).catch((saveError) => {
      request.log.warn(saveError, "Couldn't save the recent repositories list");
      return recentRepositoryStore.readRecentRepositoryPaths();
    });
    return { repositoryPath, recentRepositoryPaths };
  });

  // Without a path, the browser opens on the folder holding the current repository, where its siblings are.
  server.get("/api/folders", async (request, reply): Promise<FolderListingResponse | ApiErrorResponse> => {
    const parsedQuery = folderListingQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) return reply.code(400).send({ message: z.prettifyError(parsedQuery.error) });
    const requestedPath = parsedQuery.data.path ?? path.dirname(workingTreeSnapshotStore.readRepositoryPath());
    return listFolder(resolveRequestedFolderPath(requestedPath));
  });
}
