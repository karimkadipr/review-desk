import type { FastifyInstance } from "fastify";
import type { DecisionsRunEvent, DecisionsRunResponse } from "@reviewdesk/shared";
import { readBranchSnapshot } from "../branch/readBranchSnapshot";
import type { ClaudeExecutable } from "../claude/types";
import { readStoredDecisions, runDecisions } from "../features/decisions/runDecisions";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterDecisionsRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  // Every Claude Code config folder whose sessions are read; tests point it at a temporary folder.
  readClaudeConfigDirectoryPaths: () => Promise<string[]>;
  claudeExecutable?: ClaudeExecutable;
};

// Decisions explain the whole branch, so they read Git afresh rather than the sidebar's working-tree snapshot.
export function registerDecisionsRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable }: RegisterDecisionsRoutesOptions,
) {
  async function readDecisionsRunInput() {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    const [branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths] = await Promise.all([
      readBranchSnapshot(repository),
      loadReviewTierRules(repository.repositoryRootPath),
      readClaudeConfigDirectoryPaths(),
    ]);
    return { repository, branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths, claudeExecutable };
  }

  server.get("/api/decisions", async (): Promise<{ decisionsRun: DecisionsRunResponse | null }> => ({
    decisionsRun: await readStoredDecisions(await readDecisionsRunInput()),
  }));

  server.post("/api/decisions", async (request, reply) => {
    const decisionsRunInput = await readDecisionsRunInput();
    await streamServerSentEvents<DecisionsRunEvent>(request, reply, "the Decisions run", (sendEvent) =>
      runDecisions({ ...decisionsRunInput, onEvent: sendEvent }),
    );
  });
}
