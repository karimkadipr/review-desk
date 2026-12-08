import type { FastifyInstance } from "fastify";
import type { BigPictureRunEvent, BigPictureRunResponse } from "@reviewdesk/shared";
import { readBranchSnapshot } from "../branch/readBranchSnapshot";
import type { ClaudeExecutable } from "../claude/types";
import { readStoredBigPicture, runBigPicture } from "../features/bigPicture/runBigPicture";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterBigPictureRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  // Every Claude Code config folder whose sessions are read; tests point it at a temporary folder.
  readClaudeConfigDirectoryPaths: () => Promise<string[]>;
  claudeExecutable?: ClaudeExecutable;
};

// Overview and Data flow: one run over the whole branch, read from Git afresh.
export function registerBigPictureRoutes(
  server: FastifyInstance,
  { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable }: RegisterBigPictureRoutesOptions,
) {
  async function readBigPictureRunInput() {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    const [branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths] = await Promise.all([
      readBranchSnapshot(repository),
      loadReviewTierRules(repository.repositoryRootPath),
      readClaudeConfigDirectoryPaths(),
    ]);
    return { repository, branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths, claudeExecutable };
  }

  server.get("/api/big-picture", async (): Promise<{ bigPictureRun: BigPictureRunResponse | null }> => ({
    bigPictureRun: await readStoredBigPicture(await readBigPictureRunInput()),
  }));

  server.post("/api/big-picture", async (request, reply) => {
    const bigPictureRunInput = await readBigPictureRunInput();
    await streamServerSentEvents<BigPictureRunEvent>(request, reply, "the big-picture run", (sendEvent) =>
      runBigPicture({ ...bigPictureRunInput, onEvent: sendEvent }),
    );
  });
}
