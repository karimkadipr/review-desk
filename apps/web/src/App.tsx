import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RedFlagsResponse, RisksRunResponse, WorkingTreeChangesResponse } from "@reviewdesk/shared";
import { SETTINGS_QUERY_KEY } from "./api/constants";
import { useAgentContextQuery } from "./api/useAgentContextQuery";
import { useBranchChangesQuery } from "./api/useBranchChangesQuery";
import { useBigPictureRun } from "./api/useBigPictureRun";
import { useDecisionsRun } from "./api/useDecisionsRun";
import { useFlowDetails } from "./api/useFlowDetails";
import { useItemReviews } from "./api/useItemReviews";
import { useLearnPreferenceUpdates } from "./api/useLearnPreferenceUpdates";
import { useLearnRun } from "./api/useLearnRun";
import { useRedFlagsQuery, useSessionReportQuery } from "./api/useReviewSignalQueries";
import { useRisksRun } from "./api/useRisksRun";
import { useReviewStateQuery } from "./api/useReviewStateQuery";
import { useSettings } from "./api/useSettings";
import { useStagingMutation } from "./api/useStagingMutation";
import { useTriageRun } from "./api/useTriageRun";
import { useWorkingTreeChangesQuery } from "./api/useWorkingTreeChangesQuery";
import { ChangedFilesSidebar } from "./layout/ChangedFilesSidebar";
import { FileDiffDrawer } from "./layout/FileDiffDrawer";
import { FileViewerDrawer, type FileViewTarget } from "./layout/FileViewerDrawer";
import { MainTabs } from "./layout/MainTabs";
import { DEFAULT_MAIN_TAB_ID, MAIN_TAB_IDS_WITHOUT_SIDEBAR } from "./layout/MainTabs/constants";
import type { MainTabId } from "./layout/MainTabs/types";
import { TopBar } from "./layout/TopBar";
import { DataFlowTab } from "./tabs/DataFlowTab";
import { DecisionsTab } from "./tabs/DecisionsTab";
import { DiffTab } from "./tabs/DiffTab";
import { ImpactTab } from "./tabs/ImpactTab";
import { LearnTab } from "./tabs/LearnTab";
import { OverviewTab } from "./tabs/OverviewTab";
import { RedFlagsTab } from "./tabs/RedFlagsTab";
import { SessionTab } from "./tabs/SessionTab";
import { SettingsTab } from "./tabs/SettingsTab";
import { TriageTab } from "./tabs/TriageTab";
import { matchTriageToChangedFiles } from "./triage/matchTriageToChangedFiles";

export function App() {
  const workingTreeChangesQuery = useWorkingTreeChangesQuery();
  const agentContextQuery = useAgentContextQuery(
    fingerprintChanges(workingTreeChangesQuery.data, { withStaging: true }),
  );
  // Staging doesn't change what the branch-wide tabs explain, so it isn't part of what they watch. The base branch
  // does: picking another one reloads every branch-wide view for the new comparison.
  const settingsQuery = useSettings().settingsQuery;
  const uncommittedFingerprint = fingerprintChanges(workingTreeChangesQuery.data, { withStaging: false });
  const comparedBase = settingsQuery.data
    ? `${settingsQuery.data.branchComparison.baseRef}@${settingsQuery.data.branchComparison.mergeBaseCommit}`
    : settingsQuery.isError
      ? ""
      : undefined;
  const branchRunWatch = {
    branchName: workingTreeChangesQuery.data?.branchName,
    changesFingerprint:
      uncommittedFingerprint === undefined || comparedBase === undefined ? undefined : `${uncommittedFingerprint}\nbase:${comparedBase}`,
  };
  const { triageRunState, startTriageRun } = useTriageRun();
  const reviewStateQuery = useReviewStateQuery();
  const { learnRunState, startLearnRun } = useLearnRun();
  const { runState: decisionsRunState, startRun: startDecisionsRun } = useDecisionsRun(branchRunWatch);
  const { runState: bigPictureRunState, startRun: startBigPictureRun } = useBigPictureRun(branchRunWatch);
  const flowDetails = useFlowDetails(bigPictureRunState.run, branchRunWatch.changesFingerprint);
  const { runState: risksRunState, startRun: startRisksRun } = useRisksRun(branchRunWatch);
  const redFlagsQuery = useRedFlagsQuery(branchRunWatch.changesFingerprint);
  const sessionReportQuery = useSessionReportQuery(branchRunWatch.changesFingerprint);
  const branchChangesQuery = useBranchChangesQuery(branchRunWatch.changesFingerprint);
  // The comparison in the tab bar follows branch switches and new commits, not only window focus.
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY });
  }, [queryClient, uncommittedFingerprint]);
  const [selectedFlowId, setSelectedFlowId] = useState<string>();
  const { updateKnownLearnTopic, updateLearnSkillLevel, learnPreferenceError } =
    useLearnPreferenceUpdates();
  const stagingMutation = useStagingMutation();
  const [selectedFilePath, setSelectedFilePath] = useState<string>();
  const [selectedMainTabId, setSelectedMainTabId] = useState<MainTabId>(DEFAULT_MAIN_TAB_ID);
  const [drawerFilePath, setDrawerFilePath] = useState<string>();
  const [fileViewTarget, setFileViewTarget] = useState<FileViewTarget>();
  const closeFileViewer = useCallback(() => setFileViewTarget(undefined), []);

  const changedFiles = workingTreeChangesQuery.data?.changedFiles ?? [];
  // Only files with uncommitted changes have a diff in Files changed; others are shown as plain paths.
  const openableFilePaths = new Set(changedFiles.map((changedFile) => changedFile.path));
  // The branch-wide views open any file the branch changed, committed or not, in the diff drawer.
  const branchChangedFileByPath = new Map(
    (branchChangesQuery.data?.changedFiles ?? []).map((branchChangedFile) => [branchChangedFile.path, branchChangedFile]),
  );
  const branchFilePaths = new Set([...branchChangedFileByPath.keys(), ...openableFilePaths]);
  const { itemReviews, itemReviewError } = useItemReviews({
    branchName: workingTreeChangesQuery.data?.branchName,
    reviewState: reviewStateQuery.data,
    diffHashByPath: branchChangesQuery.data
      ? new Map(branchChangesQuery.data.changedFiles.map((branchChangedFile) => [branchChangedFile.path, branchChangedFile.diffHash]))
      : undefined,
  });
  const drawerChangedFile = drawerFilePath === undefined ? undefined : branchChangedFileByPath.get(drawerFilePath);
  const selectedChangedFile = changedFiles.find(
    (changedFile) => changedFile.path === selectedFilePath,
  );
  const hasTriageRun = triageRunState.triagedFiles.length > 0;
  const { currentTriagedFiles, triagedFileByPath, untriagedChangedFiles } =
    matchTriageToChangedFiles(changedFiles, triageRunState.triagedFiles);
  // Staging is how a file is marked reviewed: a fully staged file is a reviewed one.
  const stagingStateByPath = new Map(changedFiles.map((changedFile) => [changedFile.path, changedFile.stagingState]));
  const reviewedFilePaths = new Set(
    changedFiles.filter((changedFile) => changedFile.stagingState === "staged").map((changedFile) => changedFile.path),
  );
  const errorMessages = [
    workingTreeChangesQuery.error?.message,
    reviewStateQuery.error &&
      `Couldn't load your Learn settings: ${reviewStateQuery.error.message}`,
    learnPreferenceError &&
      `Couldn't save your Learn settings: ${learnPreferenceError.message}`,
    itemReviewError && `Couldn't save what you marked reviewed: ${itemReviewError.message}`,
    stagingMutation.error &&
      `Couldn't change what is staged: ${stagingMutation.error.message}`,
  ].filter((errorMessage) => Boolean(errorMessage));

  function openFileDiff(filePath: string) {
    setSelectedFilePath(filePath);
    setSelectedMainTabId("diff");
  }

  function openBranchFileDiff(filePath: string) {
    if (branchChangedFileByPath.has(filePath)) setDrawerFilePath(filePath);
    else openFileDiff(filePath);
  }

  function openFlow(flowId: string) {
    setSelectedFlowId(flowId);
    setSelectedMainTabId("flows");
  }


  const closeDrawer = useCallback(() => setDrawerFilePath(undefined), []);

  function changeFilesStaged(paths: readonly string[], isStaged: boolean) {
    if (paths.length === 0) return;
    stagingMutation.mutate({ stagingAction: isStaged ? "stage" : "unstage", paths });
  }

  return (
    <div className="flex h-screen flex-col bg-canvas text-gray-100">
      <TopBar
        workingTreeChanges={workingTreeChangesQuery.data}
        isRepositoryUnavailable={
          workingTreeChangesQuery.isError && !workingTreeChangesQuery.data
        }
        isRefreshing={workingTreeChangesQuery.isFetching}
        onRefresh={() => void workingTreeChangesQuery.refetch()}
      />
      {errorMessages.map((errorMessage) => (
        <p
          key={errorMessage}
          className="border-b border-danger-fg/40 bg-danger-fg/10 px-4 py-2 text-gray-100"
        >
          {errorMessage}
        </p>
      ))}
      <MainTabs
        selectedMainTabId={selectedMainTabId}
        onMainTabSelect={setSelectedMainTabId}
        tabCounts={{
          diff: changedFiles.length,
          redFlags: countRedFlags(redFlagsQuery.data, risksRunState.run),
        }}
        sidebar={
          MAIN_TAB_IDS_WITHOUT_SIDEBAR.includes(selectedMainTabId) ? null : (
          <aside className="w-[340px] shrink-0 border-r border-border-muted">
            {workingTreeChangesQuery.isPending ? (
              <p className="p-4 text-fg-muted">Reading Git…</p>
            ) : (
              <ChangedFilesSidebar
                changedFiles={changedFiles}
                triagedFileByPath={triagedFileByPath}
                hasTriageRun={hasTriageRun}
                selectedFilePath={selectedFilePath}
                reviewedFilePaths={reviewedFilePaths}
                onFileSelect={openFileDiff}
                isStagingPending={stagingMutation.isPending}
                onStagingChange={(stagingAction, paths) =>
                  stagingMutation.mutate({ stagingAction, paths })
                }
              />
            )}
          </aside>
          )
        }
      >
        {selectedMainTabId === "triage" && (
          <TriageTab
            triageRunState={triageRunState}
            currentTriagedFiles={currentTriagedFiles}
            changedFileCount={changedFiles.length}
            untriagedFileCount={hasTriageRun ? untriagedChangedFiles.length : 0}
            selectedFilePath={selectedFilePath}
            stagingStateByPath={stagingStateByPath}
            isStagingPending={stagingMutation.isPending}
            onRunTriage={() => void startTriageRun()}
            onFileOpen={openFileDiff}
            onStagedChange={changeFilesStaged}
          />
        )}
        {selectedMainTabId === "learn" && (
          <LearnTab
            learnRunState={learnRunState}
            changedFiles={changedFiles}
            learnSkillLevel={reviewStateQuery.data?.learnSkillLevel ?? ""}
            knownLearnTopics={reviewStateQuery.data?.knownLearnTopics ?? []}
            onRunLearn={() => void startLearnRun()}
            onFileOpen={openFileDiff}
            onLearnSkillLevelSave={updateLearnSkillLevel}
            onKnownLearnTopicChange={(knownLearnTopic, isKnown) =>
              updateKnownLearnTopic({ knownLearnTopic, isKnown })
            }
          />
        )}
        {selectedMainTabId === "diff" && (
          <DiffTab
            selectedChangedFile={selectedChangedFile}
            selectedTriagedFile={
              selectedFilePath
                ? triagedFileByPath.get(selectedFilePath)
                : undefined
            }
            hasTriageRun={hasTriageRun}
            selectedFileAgentContext={agentContextQuery.data?.files.find(
              (fileAgentContext) => fileAgentContext.path === selectedFilePath,
            )}
            hasAgentHistory={(agentContextQuery.data?.sessionCount ?? 0) > 0}
            isStagingPending={stagingMutation.isPending}
            onStagedChange={(filePath, isStaged) => changeFilesStaged([filePath], isStaged)}
          />
        )}
        {selectedMainTabId === "overview" && (
          <OverviewTab
            bigPictureRunState={bigPictureRunState}
            decisionCount={decisionsRunState.run?.decisions.length}
            openableFilePaths={branchFilePaths}
            onRunBigPicture={() => void startBigPictureRun()}
            onFileOpen={openBranchFileDiff}
            onFlowOpen={openFlow}
            onDecisionsOpen={() => setSelectedMainTabId("decisions")}
            riskCount={countRedFlags(redFlagsQuery.data, risksRunState.run)}
            onRisksOpen={() => setSelectedMainTabId("redFlags")}
          />
        )}
        {selectedMainTabId === "decisions" && (
          <DecisionsTab
            decisionsRunState={decisionsRunState}
            openableFilePaths={branchFilePaths}
            itemReviews={itemReviews}
            onRunDecisions={() => void startDecisionsRun()}
            onFileOpen={openBranchFileDiff}
          />
        )}
        {selectedMainTabId === "flows" && (
          <DataFlowTab
            bigPictureRunState={bigPictureRunState}
            selectedFlowId={selectedFlowId}
            onFlowSelect={setSelectedFlowId}
            openableFilePaths={branchFilePaths}
            itemReviews={itemReviews}
            onRunBigPicture={() => void startBigPictureRun()}
            onFileOpen={openBranchFileDiff}
            flowDetails={flowDetails}
            onFileView={setFileViewTarget}
          />
        )}
        {selectedMainTabId === "redFlags" && (
          <RedFlagsTab
            redFlags={redFlagsQuery.data}
            isRedFlagsLoading={redFlagsQuery.isPending}
            redFlagsError={redFlagsQuery.error?.message}
            risksRunState={risksRunState}
            openableFilePaths={branchFilePaths}
            itemReviews={itemReviews}
            onRunRisks={() => void startRisksRun()}
            onFileOpen={openBranchFileDiff}
          />
        )}
        {selectedMainTabId === "impact" && (
          <ImpactTab
            risksRunState={risksRunState}
            openableFilePaths={branchFilePaths}
            itemReviews={itemReviews}
            onRunRisks={() => void startRisksRun()}
            onFileOpen={openBranchFileDiff}
          />
        )}
        {selectedMainTabId === "session" && (
          <SessionTab
            sessionReport={sessionReportQuery.data}
            isLoading={sessionReportQuery.isPending}
            errorMessage={sessionReportQuery.error?.message}
            openableFilePaths={branchFilePaths}
            onFileOpen={openBranchFileDiff}
          />
        )}
        {selectedMainTabId === "settings" && <SettingsTab />}
      </MainTabs>
      {fileViewTarget && (
        <FileViewerDrawer
          fileViewTarget={fileViewTarget}
          onOpenDiff={
            branchChangedFileByPath.has(fileViewTarget.filePath)
              ? () => {
                  setFileViewTarget(undefined);
                  openBranchFileDiff(fileViewTarget.filePath);
                }
              : undefined
          }
          onClose={closeFileViewer}
        />
      )}
      {drawerChangedFile && (
        <FileDiffDrawer
          branchChangedFile={drawerChangedFile}
          canOpenInFiles={openableFilePaths.has(drawerChangedFile.path)}
          onOpenInFiles={() => {
            setDrawerFilePath(undefined);
            openFileDiff(drawerChangedFile.path);
          }}
          onClose={closeDrawer}
        />
      )}
    </div>
  );
}

// The Red flags tab's counter: the serious findings only (high and medium), plus claims the diff doesn't back up.
function countRedFlags(redFlags: RedFlagsResponse | undefined, risksRun: RisksRunResponse | undefined) {
  if (!redFlags) return undefined;
  const seriousFlagCount = redFlags.redFlags.filter((redFlag) => redFlag.severity !== "low").length;
  const unbackedClaimCount = risksRun?.claims.filter((claim) => claim.verdict !== "done").length ?? 0;
  return seriousFlagCount + unbackedClaimCount || undefined;
}

// What a read depends on: the branch and each file's diff, and for the agent context its staging too.
function fingerprintChanges(workingTreeChanges: WorkingTreeChangesResponse | undefined, { withStaging }: { withStaging: boolean }) {
  if (!workingTreeChanges) return undefined;
  return [
    workingTreeChanges.branchName,
    ...workingTreeChanges.changedFiles.map(
      (changedFile) => `${changedFile.path}:${changedFile.diffHash}${withStaging ? `:${changedFile.stagingState}` : ""}`,
    ),
  ].join("\n");
}
