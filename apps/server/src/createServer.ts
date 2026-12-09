import Fastify from "fastify";
import type { ApiErrorResponse, HealthResponse } from "@reviewdesk/shared";
import { applyClaudeModelName } from "./claude/applyClaudeModelName";
import { ClaudeRunnerError } from "./claude/ClaudeRunnerError";
import type { ClaudeExecutable } from "./claude/types";
import { createWorkingTreeSnapshotStore } from "./git/createWorkingTreeSnapshotStore";
import { NotAGitRepositoryError } from "./git/NotAGitRepositoryError";
import { createRecentRepositoryStore } from "./repositoryPicker/createRecentRepositoryStore";
import { DEFAULT_RECENT_REPOSITORIES_FILE_PATH } from "./repositoryPicker/constants";
import { FolderNotFoundError } from "./repositoryPicker/listFolder";
import { createReviewStateStore } from "./reviewState/createReviewStateStore";
import { ReviewTierRulesError } from "./reviewTierRules/ReviewTierRulesError";
import { createAgentContextReader } from "./features/agentContext/createAgentContextReader";
import { findClaudeConfigDirectoryPaths } from "./features/agentContext/findClaudeConfigDirectoryPaths";
import { registerAgentContextRoutes } from "./routes/registerAgentContextRoutes";
import { registerBigPictureRoutes } from "./routes/registerBigPictureRoutes";
import { registerClaudeRoutes } from "./routes/registerClaudeRoutes";
import { registerDecisionsRoutes } from "./routes/registerDecisionsRoutes";
import { registerLearnRoutes } from "./routes/registerLearnRoutes";
import { registerRepositoryRoutes } from "./routes/registerRepositoryRoutes";
import { registerReviewBatchesRoutes } from "./routes/registerReviewBatchesRoutes";
import { registerReviewSignalsRoutes } from "./routes/registerReviewSignalsRoutes";
import { registerReviewStateRoutes } from "./routes/registerReviewStateRoutes";
import { registerSettingsRoutes } from "./routes/registerSettingsRoutes";
import { registerTriageRoutes } from "./routes/registerTriageRoutes";
import { registerWebAppRoutes } from "./routes/registerWebAppRoutes";
import { registerWorkingTreeRoutes } from "./routes/registerWorkingTreeRoutes";

const SERVER_VERSION = "0.0.0";

type CreateServerOptions = {
  repositoryPath: string;
  logLevel?: "info" | "warn" | "silent";
  claudeExecutable?: ClaudeExecutable;
  webAssetsPath?: string;
  // Shared by triage and Learn; tests shrink it to force several batches.
  batchCharacterBudget?: number;
  // From --model or REVIEWDESK_MODEL; undefined keeps Claude Code's default model.
  claudeModelName?: string;
  // Defaults to CLAUDE_CONFIG_DIR or ~/.claude; tests pass a temporary folder so real transcripts are never read.
  claudeConfigDirectoryPath?: string;
  // Where the agent context looks for session history. Defaults to the folder above when a test passes one, and
  // otherwise to every Claude Code config folder on the machine (findClaudeConfigDirectoryPaths).
  agentContextConfigDirectoryPaths?: string[];
  // Defaults to ~/.reviewdesk/recent-repositories.json; tests pass a temporary file.
  recentRepositoriesFilePath?: string;
};

export async function createServer({
  repositoryPath,
  logLevel = "info",
  claudeExecutable: claudeExecutableWithoutModel,
  webAssetsPath,
  batchCharacterBudget,
  claudeModelName,
  claudeConfigDirectoryPath: requestedClaudeConfigDirectoryPath,
  agentContextConfigDirectoryPaths,
  recentRepositoriesFilePath = DEFAULT_RECENT_REPOSITORIES_FILE_PATH,
}: CreateServerOptions) {
  // Every Claude Code account's sessions are read, so the developer's history is found whichever account they use.
  const readClaudeConfigDirectoryPaths = async () =>
    agentContextConfigDirectoryPaths ??
    (requestedClaudeConfigDirectoryPath ? [requestedClaudeConfigDirectoryPath] : await findClaudeConfigDirectoryPaths(process.env));
  const readAgentContext = createAgentContextReader(readClaudeConfigDirectoryPaths);
  const claudeExecutable = applyClaudeModelName(claudeExecutableWithoutModel, claudeModelName);
  const server = Fastify({ logger: { level: logLevel } });

  server.setErrorHandler((error, request, reply) => {
    if (error instanceof NotAGitRepositoryError ||
      error instanceof ReviewTierRulesError ||
      error instanceof FolderNotFoundError) {
      return reply.code(400).send({ message: error.message } satisfies ApiErrorResponse);
    }
    if (error instanceof ClaudeRunnerError) {
      request.log.warn({ failureKind: error.failureKind }, error.message);
      return reply.code(502).send({ message: error.message } satisfies ApiErrorResponse);
    }
    request.log.error(error);
    return reply.code(500).send({ message: "Unexpected server error. See the terminal for details." } satisfies ApiErrorResponse);
  });

  // The repository can be switched from the UI, so routes ask the store for it on every request.
  const workingTreeSnapshotStore = createWorkingTreeSnapshotStore(repositoryPath);
  server.get("/api/health", async (): Promise<HealthResponse> => ({
    isOk: true,
    repositoryPath: workingTreeSnapshotStore.readRepositoryPath(),
    serverVersion: SERVER_VERSION,
  }));

  registerRepositoryRoutes(server, {
    workingTreeSnapshotStore,
    recentRepositoryStore: createRecentRepositoryStore(recentRepositoriesFilePath),
  });
  registerWorkingTreeRoutes(server, { workingTreeSnapshotStore });
  registerClaudeRoutes(server, { readRepositoryPath: workingTreeSnapshotStore.readRepositoryPath, claudeExecutable });
  registerAgentContextRoutes(server, { workingTreeSnapshotStore, readAgentContext });
  registerTriageRoutes(server, { workingTreeSnapshotStore, readAgentContext, claudeExecutable, batchCharacterBudget });
  const reviewStateStore = createReviewStateStore(async () => {
    const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
    return repository.repositoryRootPath;
  });
  registerReviewStateRoutes(server, { reviewStateStore });
  registerLearnRoutes(server, { workingTreeSnapshotStore, reviewStateStore, claudeExecutable, batchCharacterBudget });
  registerReviewBatchesRoutes(server, { workingTreeSnapshotStore, readAgentContext, claudeExecutable });
  registerDecisionsRoutes(server, { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable });
  registerBigPictureRoutes(server, { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable });
  registerReviewSignalsRoutes(server, { workingTreeSnapshotStore, readClaudeConfigDirectoryPaths, claudeExecutable });
  registerSettingsRoutes(server, { workingTreeSnapshotStore });
  if (webAssetsPath) await registerWebAppRoutes(server, webAssetsPath);

  return server;
}
