import { useState } from "react";
import { useDecisionsRun } from "./api/useDecisionsRun";
import { useFileReviewUpdate } from "./api/useFileReviewUpdate";
import { useLearnPreferenceUpdates } from "./api/useLearnPreferenceUpdates";
import { useLearnRun } from "./api/useLearnRun";
import { useReviewStateQuery } from "./api/useReviewStateQuery";
import { useStagingMutation } from "./api/useStagingMutation";
import { useTriageRun } from "./api/useTriageRun";
import { useWorkingTreeChangesQuery } from "./api/useWorkingTreeChangesQuery";
import { ChangedFilesSidebar } from "./layout/ChangedFilesSidebar";
import { MainTabs } from "./layout/MainTabs";
import { VISIBLE_MAIN_TABS } from "./layout/MainTabs/constants";
import type { MainTabId } from "./layout/MainTabs/types";
import { TopBar } from "./layout/TopBar";
import { findReviewedFilePaths } from "./review/findReviewedFilePaths";
import { DecisionsTab } from "./tabs/DecisionsTab";
import { DiffTab } from "./tabs/DiffTab";
import { LearnTab } from "./tabs/LearnTab";
import { TriageTab } from "./tabs/TriageTab";
import { matchTriageToChangedFiles } from "./triage/matchTriageToChangedFiles";

export function App() {
  const workingTreeChangesQuery = useWorkingTreeChangesQuery();
  const { triageRunState, startTriageRun } = useTriageRun();
  const reviewStateQuery = useReviewStateQuery();
  const { updateFileReview, fileReviewError } = useFileReviewUpdate();
  const { learnRunState, startLearnRun } = useLearnRun();
  const { decisionsRunState, startDecisionsRun } = useDecisionsRun();
  const { updateKnownLearnTopic, updateLearnSkillLevel, learnPreferenceError } = useLearnPreferenceUpdates();
  const stagingMutation = useStagingMutation();
  const [selectedFilePath, setSelectedFilePath] = useState<string>();
  const [selectedMainTabId, setSelectedMainTabId] = useState<MainTabId | undefined>(VISIBLE_MAIN_TABS[0]?.id);

  const changedFiles = workingTreeChangesQuery.data?.changedFiles ?? [];
  const selectedChangedFile = changedFiles.find((changedFile) => changedFile.path === selectedFilePath);
  const hasTriageRun = triageRunState.triagedFiles.length > 0;
  const { currentTriagedFiles, triagedFileByPath, untriagedChangedFiles } = matchTriageToChangedFiles(
    changedFiles,
    triageRunState.triagedFiles,
  );
  const reviewedFilePaths = findReviewedFilePaths(changedFiles, reviewStateQuery.data);
  const errorMessages = [
    workingTreeChangesQuery.error?.message,
    reviewStateQuery.error && `Couldn't load the Reviewed ticks: ${reviewStateQuery.error.message}`,
    fileReviewError && `Couldn't save the Reviewed tick: ${fileReviewError.message}`,
    learnPreferenceError && `Couldn't save your Learn settings: ${learnPreferenceError.message}`,
    stagingMutation.error && `Couldn't change what is staged: ${stagingMutation.error.message}`,
  ].filter((errorMessage) => Boolean(errorMessage));

  function openFileDiff(filePath: string) {
    setSelectedFilePath(filePath);
    setSelectedMainTabId("diff");
  }

  // On the Decisions tab a sidebar click highlights the decisions that touched the file instead of leaving the map.
  function selectSidebarFile(filePath: string) {
    if (selectedMainTabId === "decisions") {
      setSelectedFilePath(filePath === selectedFilePath ? undefined : filePath);
      return;
    }
    openFileDiff(filePath);
  }

  // The tick stores the diff hash the sidebar shows, so it lapses as soon as a Refresh finds a newer diff.
  function changeFileReviewed(filePath: string, isReviewed: boolean) {
    const changedFile = changedFiles.find((candidateFile) => candidateFile.path === filePath);
    if (!changedFile) return;
    updateFileReview({ path: filePath, diffHash: changedFile.diffHash, isReviewed });
  }

  return (
    <div className="flex h-screen flex-col bg-gray-950 text-gray-100">
      <TopBar
        workingTreeChanges={workingTreeChangesQuery.data}
        isRepositoryUnavailable={workingTreeChangesQuery.isError && !workingTreeChangesQuery.data}
        isRefreshing={workingTreeChangesQuery.isFetching}
        onRefresh={() => void workingTreeChangesQuery.refetch()}
      />
      {errorMessages.map((errorMessage) => (
        <p key={errorMessage} className="border-b border-red-900 bg-red-950/60 px-4 py-2 text-sm text-red-300">
          {errorMessage}
        </p>
      ))}
      <div className="flex min-h-0 flex-1">
        <aside className="w-96 shrink-0 overflow-y-auto border-r border-gray-800 bg-gray-900">
          {workingTreeChangesQuery.isPending ? (
            <p className="p-4 text-sm text-gray-400">Reading Git…</p>
          ) : (
            <ChangedFilesSidebar
              changedFiles={changedFiles}
              triagedFileByPath={triagedFileByPath}
              hasTriageRun={hasTriageRun}
              selectedFilePath={selectedFilePath}
              reviewedFilePaths={reviewedFilePaths}
              onFileSelect={selectSidebarFile}
              isStagingPending={stagingMutation.isPending}
              onStagingChange={(stagingAction, paths) => stagingMutation.mutate({ stagingAction, paths })}
            />
          )}
        </aside>
        <MainTabs selectedMainTabId={selectedMainTabId} onMainTabSelect={setSelectedMainTabId}>
          {selectedMainTabId === "triage" && (
            <TriageTab
              triageRunState={triageRunState}
              currentTriagedFiles={currentTriagedFiles}
              changedFileCount={changedFiles.length}
              untriagedFileCount={hasTriageRun ? untriagedChangedFiles.length : 0}
              selectedFilePath={selectedFilePath}
              reviewedFilePaths={reviewedFilePaths}
              onRunTriage={() => void startTriageRun()}
              onFileOpen={openFileDiff}
              onFileReviewedChange={changeFileReviewed}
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
              onKnownLearnTopicChange={(knownLearnTopic, isKnown) => updateKnownLearnTopic({ knownLearnTopic, isKnown })}
            />
          )}
          {selectedMainTabId === "diff" && (
            <DiffTab
              selectedChangedFile={selectedChangedFile}
              selectedTriagedFile={selectedFilePath ? triagedFileByPath.get(selectedFilePath) : undefined}
              hasTriageRun={hasTriageRun}
              isSelectedFileReviewed={selectedFilePath !== undefined && reviewedFilePaths.has(selectedFilePath)}
              onFileReviewedChange={changeFileReviewed}
            />
          )}
          {selectedMainTabId === "decisions" && (
            <DecisionsTab
              decisionsRunState={decisionsRunState}
              changedFiles={changedFiles}
              selectedFilePath={selectedFilePath}
              onRunDecisions={() => void startDecisionsRun()}
              onFileOpen={openFileDiff}
            />
          )}
        </MainTabs>
      </div>
    </div>
  );
}
