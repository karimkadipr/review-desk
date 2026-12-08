import type { FastifyInstance } from "fastify";
import type { AgentContextResponse } from "@reviewdesk/shared";
import type { AgentContextReader } from "../features/agentContext/createAgentContextReader";
import { readAgentContextForSnapshot } from "../features/agentContext/readAgentContextForSnapshot";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";

type RegisterAgentContextRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  readAgentContext: AgentContextReader;
};

// Why each changed file was edited, from the coding agent's session history. Needs no Claude call, so it is instant.
export function registerAgentContextRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readAgentContext }: RegisterAgentContextRoutesOptions,
) {
  server.get("/api/agent-context", async (request): Promise<AgentContextResponse> =>
    readAgentContextForSnapshot(readAgentContext, await workingTreeSnapshotStore.readLatestSnapshot(), request.log),
  );
}
