import type { FastifyInstance } from "fastify";
import type { DecisionsRunEvent } from "@reviewdesk/shared";
import type { ClaudeExecutable } from "../claude/types";
import { runDecisions } from "../features/decisions/runDecisions";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterDecisionsRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  // Where Claude Code keeps session transcripts; tests point it at a temporary folder.
  claudeConfigDirectoryPath: string;
  claudeExecutable?: ClaudeExecutable;
};

export function registerDecisionsRoutes(
  server: FastifyInstance,
  {
    workingTreeSnapshotStore,
    claudeConfigDirectoryPath,
    claudeExecutable,
  }: RegisterDecisionsRoutesOptions,
) {
  server.post("/api/decisions", async (request, reply) => {
    const { repository, workingTreeChanges } =
      await workingTreeSnapshotStore.readLatestSnapshot();
    const reviewTierRules = await loadReviewTierRules(
      repository.repositoryRootPath,
    );

    await streamServerSentEvents<DecisionsRunEvent>(
      request,
      reply,
      "the Decisions run",
      (sendEvent) =>
        runDecisions({
          repository,
          workingTreeChanges,
          reviewTierRules,
          claudeConfigDirectoryPath,
          onEvent: sendEvent,
          claudeExecutable,
        }),
    );
  });
}
