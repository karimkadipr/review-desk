import { readSessionBranchName } from "../features/agentContext/keepBranchRecords";
import type { FastifyInstance } from "fastify";
import type { RedFlagsResponse, RisksRunEvent, RisksRunResponse, SessionReportResponse } from "@reviewdesk/shared";
import { readBranchSnapshot } from "../branch/readBranchSnapshot";
import type { ClaudeExecutable } from "../claude/types";
import { scanRedFlags } from "../features/redFlags/scanRedFlags";
import { readStoredRisks, runRisks } from "../features/risks/runRisks";
import { buildSessionReport, EMPTY_SESSION_REPORT } from "../features/sessionReport/buildSessionReport";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterReviewSignalsRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  readClaudeConfigDirectoryPaths: () => Promise<string[]>;
  claudeExecutable?: ClaudeExecutable;
};

// Red flags, Impact and Session: what the branch's diff and the agent's sessions say about how much to trust the work.
// The red-flag scan and the session report are free and read on every request; claims and impact are one Claude run.
export function registerReviewSignalsRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable }: RegisterReviewSignalsRoutesOptions,
) {
  async function readBranch() {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return { repository, branchSnapshot: await readBranchSnapshot(repository) };
  }

  async function readRisksRunInput() {
    const { repository, branchSnapshot } = await readBranch();
    const [reviewTierRules, claudeConfigDirectoryPaths] = await Promise.all([
      loadReviewTierRules(repository.repositoryRootPath),
      readClaudeConfigDirectoryPaths(),
    ]);
    return { repository, branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths, claudeExecutable };
  }

  server.get("/api/red-flags", async (): Promise<RedFlagsResponse> => scanRedFlags((await readBranch()).branchSnapshot.branchChanges));

  server.get("/api/session-report", async (request): Promise<SessionReportResponse> => {
    const { repository, branchSnapshot } = await readBranch();
    // The session history is extra context, never a reason to fail.
    try {
      return await buildSessionReport({
        claudeConfigDirectoryPaths: await readClaudeConfigDirectoryPaths(),
        repositoryRootPath: repository.repositoryRootPath,
        branchName: readSessionBranchName(repository),
        changedFilePaths: branchSnapshot.branchChanges.map((branchChange) => branchChange.path),
        since: branchSnapshot.branchStartedAt,
      });
    } catch (readError) {
      request.log.warn({ err: readError }, "Couldn't read Claude Code's session history for the session report.");
      return EMPTY_SESSION_REPORT;
    }
  });

  server.get("/api/risks", async (): Promise<{ risksRun: RisksRunResponse | null }> => ({
    risksRun: await readStoredRisks(await readRisksRunInput()),
  }));

  server.post("/api/risks", async (request, reply) => {
    const risksRunInput = await readRisksRunInput();
    await streamServerSentEvents<RisksRunEvent>(request, reply, "the claims and impact run", (sendEvent) =>
      runRisks({ ...risksRunInput, onEvent: sendEvent }),
    );
  });
}
