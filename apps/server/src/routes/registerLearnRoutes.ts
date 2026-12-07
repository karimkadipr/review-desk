import type { FastifyInstance } from "fastify";
import type { LearnRunEvent } from "@reviewdesk/shared";
import type { ClaudeExecutable } from "../claude/types";
import { runLearn } from "../features/learn/runLearn";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import type { ReviewStateStore } from "../reviewState/createReviewStateStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterLearnRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  reviewStateStore: ReviewStateStore;
  claudeExecutable?: ClaudeExecutable;
  batchCharacterBudget?: number;
};

// The skill level and known topics come from state.json, so the server is their only source.
export function registerLearnRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, reviewStateStore, claudeExecutable, batchCharacterBudget }: RegisterLearnRoutesOptions,
) {
  server.post("/api/learn", async (request, reply) => {
    const { repository, workingTreeChanges } = await workingTreeSnapshotStore.readLatestSnapshot();
    const reviewTierRules = await loadReviewTierRules(repository.repositoryRootPath);
    const { learnSkillLevel, knownLearnTopics } = await reviewStateStore.readReviewState();

    await streamServerSentEvents<LearnRunEvent>(request, reply, "the Learn run", (sendEvent) =>
      runLearn({
        repositoryRootPath: repository.repositoryRootPath,
        workingTreeChanges,
        reviewTierRules,
        learnSkillLevel,
        knownLearnTopics,
        onEvent: sendEvent,
        claudeExecutable,
        batchCharacterBudget,
      }),
    );
  });
}
