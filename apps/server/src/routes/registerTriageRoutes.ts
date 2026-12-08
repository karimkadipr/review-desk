import type { FastifyInstance } from "fastify";
import { triageRulesSchema, type ApiErrorResponse, type TriageRules, type TriageRunEvent } from "@reviewdesk/shared";
import { z } from "zod";
import type { ClaudeExecutable } from "../claude/types";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import type { AgentContextReader } from "../features/agentContext/createAgentContextReader";
import { readAgentContextForSnapshot } from "../features/agentContext/readAgentContextForSnapshot";
import { runTriage } from "../features/triage/runTriage";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { readTriageRules, writeTriageRules } from "../triageRules/triageRulesFile";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterTriageRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  readAgentContext: AgentContextReader;
  claudeExecutable?: ClaudeExecutable;
  batchCharacterBudget?: number;
};

// Git and rule errors answer as plain HTTP errors; once the stream starts, failures arrive as a "failed" event.
export function registerTriageRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readAgentContext, claudeExecutable, batchCharacterBudget }: RegisterTriageRoutesOptions,
) {
  server.post("/api/triage", async (request, reply) => {
    const workingTreeSnapshot = await workingTreeSnapshotStore.readLatestSnapshot();
    const { repository, workingTreeChanges } = workingTreeSnapshot;
    const reviewTierRules = await loadReviewTierRules(repository.repositoryRootPath);
    const agentContext = await readAgentContextForSnapshot(readAgentContext, workingTreeSnapshot, request.log);
    const triageRulesText = await readTriageRules(repository.repositoryRootPath);

    await streamServerSentEvents<TriageRunEvent>(request, reply, "triage", (sendEvent) =>
      runTriage({
        repositoryRootPath: repository.repositoryRootPath,
        workingTreeChanges,
        reviewTierRules,
        agentContext,
        triageRulesText,
        onEvent: sendEvent,
        claudeExecutable,
        batchCharacterBudget,
      }),
    );
  });

  // The reviewer's own scoring rules for the repository under review.
  server.get("/api/triage-rules", async (): Promise<TriageRules> => {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return { rulesText: await readTriageRules(repository.repositoryRootPath) };
  });

  server.put("/api/triage-rules", async (request, reply): Promise<TriageRules | ApiErrorResponse> => {
    const parsedBody = triageRulesSchema.safeParse(request.body);
    if (!parsedBody.success) return reply.code(400).send({ message: z.prettifyError(parsedBody.error) });
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return { rulesText: await writeTriageRules(repository.repositoryRootPath, parsedBody.data.rulesText) };
  });
}
