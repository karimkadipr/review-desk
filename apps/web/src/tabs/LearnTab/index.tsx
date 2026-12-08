import { isKnownLearnTopic, type ChangedFile, type KnownLearnTopic, type LearnItem } from "@reviewdesk/shared";
import { LEARN_ITEM_KIND_LABELS } from "../../learn/constants";
import { countFilesChangedSinceRun } from "../../learn/countFilesChangedSinceRun";
import { groupLearnItemsByKind } from "../../learn/groupLearnItemsByKind";
import type { LearnRunState } from "../../learn/types";
import { LearnItemCard } from "./LearnItemCard";
import { LearnRunStatus } from "./LearnRunStatus";
import { SkillLevelEditor } from "./SkillLevelEditor";

type LearnTabProps = {
  learnRunState: LearnRunState;
  changedFiles: readonly ChangedFile[];
  learnSkillLevel: string;
  knownLearnTopics: readonly KnownLearnTopic[];
  onRunLearn: () => void;
  onFileOpen: (filePath: string) => void;
  onLearnSkillLevelSave: (learnSkillLevel: string) => void;
  onKnownLearnTopicChange: (knownLearnTopic: KnownLearnTopic, isKnown: boolean) => void;
};

export function LearnTab({
  learnRunState,
  changedFiles,
  learnSkillLevel,
  knownLearnTopics,
  onRunLearn,
  onFileOpen,
  onLearnSkillLevelSave,
  onKnownLearnTopicChange,
}: LearnTabProps) {
  const isRunning = learnRunState.status === "running";
  const visibleLearnItems = learnRunState.learnItems.filter((learnItem) => !isKnownLearnTopic(learnItem, knownLearnTopics));
  const hiddenItemCount = learnRunState.learnItems.length - visibleLearnItems.length;
  const changedFilePaths = new Set(changedFiles.map((changedFile) => changedFile.path));
  const { completedLearnRun } = learnRunState;
  const filesChangedSinceRunCount =
    completedLearnRun && !isRunning ? countFilesChangedSinceRun(completedLearnRun.diffHashByPath, changedFiles) : 0;
  const hasRun = completedLearnRun !== undefined || learnRunState.learnItems.length > 0;

  function markAsKnown(learnItem: LearnItem) {
    onKnownLearnTopicChange({ id: learnItem.id, title: learnItem.title, kind: learnItem.kind }, true);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-gray-800 px-4 py-3">
        <button
          type="button"
          onClick={onRunLearn}
          disabled={isRunning || changedFiles.length === 0}
          className="shrink-0 flex h-8 items-center rounded-md border border-white/10 bg-primary-button px-3 text-sm font-medium text-white hover:bg-primary-button-hover disabled:opacity-50"
        >
          {isRunning ? "Running…" : hasRun ? "Run again" : "Run Learn"}
        </button>
        <LearnRunStatus learnRunState={learnRunState} />
      </div>

      <div className="shrink-0 space-y-2 border-b border-gray-800 px-4 py-3">
        <SkillLevelEditor learnSkillLevel={learnSkillLevel} onLearnSkillLevelSave={onLearnSkillLevelSave} />
        {filesChangedSinceRunCount > 0 && (
          <p className="text-sm text-amber-400">
            {filesChangedSinceRunCount} {filesChangedSinceRunCount === 1 ? "file has" : "files have"} changed since this
            briefing: run again to update it.
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-gray-950 px-4 py-4">
        {visibleLearnItems.length > 0 ? (
          <div className="max-w-4xl space-y-6">
            {groupLearnItemsByKind(visibleLearnItems).map((learnItemGroup) => (
              <section key={learnItemGroup.kind}>
                <h2 className="mb-2 text-xs font-semibold text-gray-400">
                  {LEARN_ITEM_KIND_LABELS[learnItemGroup.kind]}
                </h2>
                <ul className="space-y-2">
                  {learnItemGroup.learnItems.map((learnItem) => (
                    <LearnItemCard
                      key={learnItem.id}
                      learnItem={learnItem}
                      isExampleFileChanged={changedFilePaths.has(learnItem.exampleFromDiff.path)}
                      onFileOpen={onFileOpen}
                      onMarkAsKnown={markAsKnown}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          !isRunning && <LearnEmptyState
              hasRun={completedLearnRun !== undefined}
              hiddenItemCount={hiddenItemCount}
              sentFileCount={completedLearnRun?.sentFileCount ?? 0}
            />
        )}

        {knownLearnTopics.length > 0 && (
          <KnownTopicsList knownLearnTopics={knownLearnTopics} onKnownLearnTopicChange={onKnownLearnTopicChange} />
        )}
      </div>
    </div>
  );
}

function LearnEmptyState({
  hasRun,
  hiddenItemCount,
  sentFileCount,
}: {
  hasRun: boolean;
  hiddenItemCount: number;
  sentFileCount: number;
}) {
  if (hasRun) {
    return (
      <p className="text-sm text-gray-400">
        {sentFileCount === 0
          ? "No file in this change could be sent: only binary, secret, lockfile or always_low files changed."
          : hiddenItemCount > 0
          ? "Every topic in this briefing is marked as known."
          : "Claude found nothing new or unusual worth explaining in this change."}
      </p>
    );
  }
  return (
    <div className="max-w-xl text-sm text-gray-400">
      <p>
        Learn writes a short briefing on the libraries, APIs, language features and patterns this change uses, focused on
        what is new or easy to misuse, with a snippet from the diff for each.
      </p>
      <p className="mt-2 text-gray-400">
        Lockfiles, secret files and files matched by always_low in .review-tiers.yml are not sent. Results are cached, so
        running again with no changes is instant and free.
      </p>
    </div>
  );
}

type KnownTopicsListProps = {
  knownLearnTopics: readonly KnownLearnTopic[];
  onKnownLearnTopicChange: (knownLearnTopic: KnownLearnTopic, isKnown: boolean) => void;
};

function KnownTopicsList({ knownLearnTopics, onKnownLearnTopicChange }: KnownTopicsListProps) {
  return (
    <div className="mt-8 max-w-4xl text-xs text-gray-400">
      <p className="mb-1">Hidden because you marked them as known:</p>
      <ul className="flex flex-wrap gap-2">
        {knownLearnTopics.map((knownTopic) => (
          <li key={knownTopic.id} className="flex items-center gap-1 rounded-full border border-gray-700 bg-gray-900 py-0.5 pr-1 pl-2.5">
            {knownTopic.title}
            <button
              type="button"
              onClick={() => onKnownLearnTopicChange(knownTopic, false)}
              aria-label={`Show ${knownTopic.title} again`}
              title="Show this topic again"
              className="rounded-full px-1 text-gray-500 hover:bg-gray-800 hover:text-gray-200"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
