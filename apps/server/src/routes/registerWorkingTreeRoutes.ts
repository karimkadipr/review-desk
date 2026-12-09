import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  stagingRequestSchema,
  type ApiErrorResponse,
  type FileDiffResponse,
  type WorkingTreeChangesResponse,
} from "@reviewdesk/shared";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { stageFiles, unstageFiles } from "../git/staging";
import type { WorkingTreeSnapshot } from "../git/types";

type RegisterWorkingTreeRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
};

function toWorkingTreeChangesResponse({ repository, workingTreeChanges }: WorkingTreeSnapshot): WorkingTreeChangesResponse {
  return {
    repositoryName: repository.repositoryName,
    branchName: repository.branchName,
    hasCommits: repository.hasCommits,
    changedFiles: workingTreeChanges.map(({ diffText: _diffText, ...changedFile }) => changedFile),
  };
}

export function registerWorkingTreeRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore }: RegisterWorkingTreeRoutesOptions,
) {
  server.get("/api/changes", async (): Promise<WorkingTreeChangesResponse> =>
    toWorkingTreeChangesResponse(await workingTreeSnapshotStore.readFreshSnapshot()),
  );

  // Quick clicks send several requests; Git takes one at a time, or they would fight over the index lock.
  let stagingQueue: Promise<unknown> = Promise.resolve();
  function runInStagingQueue<Result>(runStep: () => Promise<Result>): Promise<Result> {
    const step = stagingQueue.then(runStep, runStep);
    stagingQueue = step.catch(() => undefined);
    return step;
  }

  // Only paths the sidebar lists can be staged, so a request can never pass Git an option or an unrelated path.
  // A rename also stages or unstages its old path, or Git would keep half of it. The reply re-reads only those files.
  function registerStagingRoute(routePath: string, runStaging: typeof stageFiles) {
    server.post(routePath, async (request, reply): Promise<WorkingTreeChangesResponse | ApiErrorResponse> => {
      const parsedBody = stagingRequestSchema.safeParse(request.body);
      if (!parsedBody.success) return reply.code(400).send({ message: z.prettifyError(parsedBody.error) });
      return runInStagingQueue(() => stageAndReread(parsedBody.data.paths, runStaging, reply));
    });
  }

  async function stageAndReread(
    paths: readonly string[],
    runStaging: typeof stageFiles,
    reply: FastifyReply,
  ): Promise<WorkingTreeChangesResponse | ApiErrorResponse> {
    const { repository, workingTreeChanges } = await workingTreeSnapshotStore.readLatestSnapshot();
    const workingTreeChangeByPath = new Map(workingTreeChanges.map((change) => [change.path, change]));
    const unknownPath = paths.find((filePath) => !workingTreeChangeByPath.has(filePath));
    if (unknownPath !== undefined) {
      return reply.code(400).send({ message: `${unknownPath} is not in the changed files. Try Refresh.` });
    }
    const gitPaths = [
      ...new Set(
        paths.flatMap((filePath) => {
          const previousPath = workingTreeChangeByPath.get(filePath)?.previousPath;
          return previousPath ? [filePath, previousPath] : [filePath];
        }),
      ),
    ];
    await runStaging(repository, gitPaths);
    return toWorkingTreeChangesResponse(await workingTreeSnapshotStore.readSnapshotAfterChangingFiles(gitPaths));
  }
  registerStagingRoute("/api/changes/stage", stageFiles);
  registerStagingRoute("/api/changes/unstage", unstageFiles);

  server.get<{ Querystring: { path?: string } }>(
    "/api/changes/file-diff",
    async (request, reply): Promise<FileDiffResponse | ApiErrorResponse> => {
      const requestedFilePath = request.query.path;
      if (!requestedFilePath) return reply.code(400).send({ message: "The path query parameter is required." });

      const { workingTreeChanges } = await workingTreeSnapshotStore.readLatestSnapshot();
      const workingTreeChange = workingTreeChanges.find((change) => change.path === requestedFilePath);
      if (!workingTreeChange) {
        return reply.code(404).send({ message: `${requestedFilePath} has no changes. Try Refresh.` });
      }
      return {
        path: workingTreeChange.path,
        diffKind: workingTreeChange.diffKind,
        diffText: workingTreeChange.diffText,
      };
    },
  );
}
