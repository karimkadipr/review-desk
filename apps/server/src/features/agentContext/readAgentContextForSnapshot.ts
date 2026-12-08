import type { FastifyBaseLogger } from "fastify";
import type { AgentContextResponse } from "@reviewdesk/shared";
import { readLastCommitTime } from "../../git/readLastCommitTime";
import type { WorkingTreeSnapshot } from "../../git/types";
import type { AgentContextReader } from "./createAgentContextReader";
import { readSessionBranchName } from "./keepBranchRecords";

const NO_AGENT_CONTEXT: AgentContextResponse = { sessionCount: 0, taskRequests: [], files: [] };

// The session history is extra context, never a reason to fail: an unreadable or reformatted file means none.
export async function readAgentContextForSnapshot(
  readAgentContext: AgentContextReader,
  { repository, workingTreeChanges }: WorkingTreeSnapshot,
  logger: FastifyBaseLogger,
): Promise<AgentContextResponse> {
  try {
    return await readAgentContext({
      repositoryRootPath: repository.repositoryRootPath,
      branchName: readSessionBranchName(repository),
      changedFilePaths: workingTreeChanges.map((workingTreeChange) => workingTreeChange.path),
      since: await readLastCommitTime(repository),
    });
  } catch (readError) {
    logger.warn({ err: readError }, "Couldn't read Claude Code's session history; going on without it.");
    return NO_AGENT_CONTEXT;
  }
}
