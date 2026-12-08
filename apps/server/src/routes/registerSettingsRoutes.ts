import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { reviewdeskSettingsSchema, type ApiErrorResponse, type SettingsResponse } from "@reviewdesk/shared";
import { findDefaultBaseBranch, listBranchNames, readBranchSnapshot } from "../branch/readBranchSnapshot";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import type { OpenedRepository } from "../git/types";
import { readSettings, writeSettings } from "../settings/settingsFile";

type RegisterSettingsRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
};

async function buildSettingsResponse(repository: OpenedRepository): Promise<SettingsResponse> {
  const [savedSettings, defaultBaseBranch, branchNames, branchSnapshot] = await Promise.all([
    readSettings(repository.repositoryRootPath),
    findDefaultBaseBranch(repository),
    listBranchNames(repository),
    readBranchSnapshot(repository),
  ]);
  return { savedSettings, defaultBaseBranch, branchNames, branchComparison: branchSnapshot.branchComparison };
}

// Per-repository settings, and the branch comparison they lead to, so the page can show what the big-picture tabs read.
export function registerSettingsRoutes(server: FastifyInstance, { workingTreeSnapshotStore }: RegisterSettingsRoutesOptions) {
  server.get("/api/settings", async (): Promise<SettingsResponse> => {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return buildSettingsResponse(repository);
  });

  server.put("/api/settings", async (request, reply): Promise<SettingsResponse | ApiErrorResponse> => {
    const parsedBody = reviewdeskSettingsSchema.safeParse(request.body);
    if (!parsedBody.success) return reply.code(400).send({ message: z.prettifyError(parsedBody.error) });
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    await writeSettings(repository.repositoryRootPath, parsedBody.data);
    return buildSettingsResponse(repository);
  });
}
