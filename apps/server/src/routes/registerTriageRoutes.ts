import type { FastifyInstance } from "fastify";
import type { TriageRunEvent } from "@reviewdesk/shared";
import type { ClaudeExecutable } from "../claude/types";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { runTriage } from "../features/triage/runTriage";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterTriageRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  claudeExecutable?: ClaudeExecutable;
  batchCharacterBudget?: number;
};

// Git and rule errors answer as plain HTTP errors; once the stream starts, failures arrive as a "failed" event.
export function registerTriageRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, claudeExecutable, batchCharacterBudget }: RegisterTriageRoutesOptions,
) {
  server.post("/api/triage", async (request, reply) => {
    const { repository, workingTreeChanges } = await workingTreeSnapshotStore.readLatestSnapshot();
    const reviewTierRules = await loadReviewTierRules(repository.repositoryRootPath);

    await streamServerSentEvents<TriageRunEvent>(request, reply, "triage", (sendEvent) =>
      runTriage({
        repositoryRootPath: repository.repositoryRootPath,
        workingTreeChanges,
        reviewTierRules,
        onEvent: sendEvent,
        claudeExecutable,
        batchCharacterBudget,
      }),
    );
  });
}
