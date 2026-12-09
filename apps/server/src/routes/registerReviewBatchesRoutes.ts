import type { FastifyInstance } from "fastify";
import type { ReviewBatchesRunEvent, StoredReviewBatchesResponse } from "@reviewdesk/shared";
import type { ClaudeExecutable } from "../claude/types";
import type { AgentContextReader } from "../features/agentContext/createAgentContextReader";
import { readAgentContextForSnapshot } from "../features/agentContext/readAgentContextForSnapshot";
import { readStoredReviewBatches, runReviewBatches } from "../features/reviewBatches/runReviewBatches";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterReviewBatchesRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  readAgentContext: AgentContextReader;
  claudeExecutable?: ClaudeExecutable;
};

// Files › Batches: the uncommitted change split into small features, to review one at a time.
export function registerReviewBatchesRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readAgentContext, claudeExecutable }: RegisterReviewBatchesRoutesOptions,
) {
  // The last batches made on this branch. Never calls Claude, so a page load costs nothing.
  server.get("/api/review-batches", async (): Promise<StoredReviewBatchesResponse> => {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return { reviewBatchesRun: await readStoredReviewBatches(repository.repositoryRootPath, repository.branchName) };
  });

  server.post("/api/review-batches", async (request, reply) => {
    const workingTreeSnapshot = await workingTreeSnapshotStore.readLatestSnapshot();
    const { repository, workingTreeChanges } = workingTreeSnapshot;
    const agentContext = await readAgentContextForSnapshot(readAgentContext, workingTreeSnapshot, request.log);

    await streamServerSentEvents<ReviewBatchesRunEvent>(request, reply, "the batching", (sendEvent) =>
      runReviewBatches({
        repositoryRootPath: repository.repositoryRootPath,
        branchName: repository.branchName,
        workingTreeChanges,
        agentContext,
        claudeExecutable,
        onEvent: sendEvent,
      }),
    );
  });
}
