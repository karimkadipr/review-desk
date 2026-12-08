import type { FastifyInstance } from "fastify";
import type {
  ApiErrorResponse,
  BigPictureRunEvent,
  BigPictureRunResponse,
  FlowDetailsRunEvent,
  RepositoryFileResponse,
} from "@reviewdesk/shared";
import { readBranchSnapshot } from "../branch/readBranchSnapshot";
import type { ClaudeExecutable } from "../claude/types";
import { readStoredBigPicture, runBigPicture } from "../features/bigPicture/runBigPicture";
import { readStoredFlowDetails, runFlowDetails } from "../features/flowDetails/runFlowDetails";
import { readRepositoryTextFile } from "../git/readRepositoryTextFile";
import type { WorkingTreeSnapshotStore } from "../git/createWorkingTreeSnapshotStore";
import { loadReviewTierRules } from "../reviewTierRules/loadReviewTierRules";
import { streamServerSentEvents } from "./streamServerSentEvents";

type RegisterBigPictureRoutesOptions = {
  workingTreeSnapshotStore: WorkingTreeSnapshotStore;
  // Every Claude Code config folder whose sessions are read; tests point it at a temporary folder.
  readClaudeConfigDirectoryPaths: () => Promise<string[]>;
  claudeExecutable?: ClaudeExecutable;
};

const REFUSED_FILE_MESSAGES = {
  outside: "That path is outside the repository.",
  secret: "Reviewdesk doesn't show files that may hold secrets.",
  missing: "That file doesn't exist in the working tree.",
  "too-large": "That file is too large to show.",
  binary: "That file isn't text.",
} as const;

// Overview and Data flow: one run over the whole branch, read from Git afresh. Each flow can then be detailed on its
// own, and any file a step passes through can be read whole.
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

  // The flows of the stored Data flow run, with what details need: never calls Claude.
  async function readFlowDetailsInput() {
    const bigPictureRunInput = await readBigPictureRunInput();
    const bigPictureRun = await readStoredBigPicture(bigPictureRunInput);
    return {
      flows: bigPictureRun?.flows ?? [],
      flowDetailsInput: {
        repositoryRootPath: bigPictureRunInput.repository.repositoryRootPath,
        branchSnapshot: bigPictureRunInput.branchSnapshot,
        claudeExecutable,
      },
    };
  }

  server.get("/api/big-picture/flow-details", async () => {
    const { flows, flowDetailsInput } = await readFlowDetailsInput();
    return { flowDetailsByFlowId: await readStoredFlowDetails(flowDetailsInput, flows) };
  });

  server.post<{ Querystring: { flowId?: string } }>(
    "/api/big-picture/flow-details",
    async (request, reply): Promise<ApiErrorResponse | undefined> => {
      const { flowId } = request.query;
      if (!flowId) return reply.code(400).send({ message: "The flowId query parameter is required." });
      const { flows, flowDetailsInput } = await readFlowDetailsInput();
      const flow = flows.find((storedFlow) => storedFlow.id === flowId);
      if (!flow) return reply.code(404).send({ message: "That flow isn't in the last Data flow run. Run Data flow again." });
      await streamServerSentEvents<FlowDetailsRunEvent>(request, reply, "the flow details run", (sendEvent) =>
        runFlowDetails({ ...flowDetailsInput, flow, onEvent: sendEvent }),
      );
      return undefined;
    },
  );

  // A whole file as it is now, so a step's code can be read in place, also in files the branch didn't change.
  server.get<{ Querystring: { path?: string } }>(
    "/api/file",
    async (request, reply): Promise<RepositoryFileResponse | ApiErrorResponse> => {
      const requestedFilePath = request.query.path;
      if (!requestedFilePath) return reply.code(400).send({ message: "The path query parameter is required." });
      const { repository } = await workingTreeSnapshotStore.readLatestSnapshot();
      const fileRead = await readRepositoryTextFile(repository.repositoryRootPath, requestedFilePath);
      if (fileRead.status === "refused") {
        return reply.code(fileRead.reason === "missing" ? 404 : 400).send({ message: REFUSED_FILE_MESSAGES[fileRead.reason] });
      }
      return { path: requestedFilePath, text: fileRead.text };
    },
  );
}
