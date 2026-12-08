import type { Claim, RedFlag, RedFlagKind, RedFlagsResponse, RisksRunResponse } from "@reviewdesk/shared";
import type { BranchRunState } from "../api/useBranchRun";
import type { ItemReviews } from "../api/useItemReviews";
import { BranchRunHeader } from "../bigPicture/BranchRunHeader";
import { ReviewProgress, ReviewToggleButton } from "../review/ReviewControls";
import { claimReviewItem, redFlagReviewItem } from "../review/reviewItems";
import { CLAIM_VERDICT_TEXT, RED_FLAG_KIND_TEXT, SEVERITY_LABELS, SEVERITY_ORDER } from "../reviewSignals/constants";
import { FileLocation } from "../reviewSignals/FileLocation";
import { SeverityDot } from "../reviewSignals/SeverityDot";
import { Section } from "../ui/Section";

type RedFlagsTabProps = {
  redFlags: RedFlagsResponse | undefined;
  isRedFlagsLoading: boolean;
  redFlagsError: string | undefined;
  risksRunState: BranchRunState<RisksRunResponse>;
  openableFilePaths: ReadonlySet<string>;
  itemReviews: ItemReviews;
  onRunRisks: () => void;
  onFileOpen: (filePath: string) => void;
};

// The shortcuts that make unfinished work look done, most serious first: claims the diff doesn't back up, then what
// the free scan of the diff found. The scan is pattern matching: each finding is a place to look, not a verdict.
export function RedFlagsTab({
  redFlags,
  isRedFlagsLoading,
  redFlagsError,
  risksRunState,
  openableFilePaths,
  itemReviews,
  onRunRisks,
  onFileOpen,
}: RedFlagsTabProps) {
  const risksRun = risksRunState.run;
  const unbackedClaims = risksRun?.claims.filter((claim) => claim.verdict !== "done") ?? [];
  const backedClaims = risksRun?.claims.filter((claim) => claim.verdict === "done") ?? [];
  const flagGroups = groupFlagsByKind(redFlags?.redFlags ?? []);
  const flagCountBySeverity = { high: 0, medium: 0, low: 0 };
  redFlags?.redFlags.forEach((redFlag) => {
    flagCountBySeverity[redFlag.severity] += 1;
  });
  // What the reviewer has to get through: every finding and every claim the diff doesn't back up.
  const reviewItems = [...unbackedClaims.map(claimReviewItem), ...(redFlags?.redFlags ?? []).map(redFlagReviewItem)];
  const reviewedCount = reviewItems.filter((reviewItem) => itemReviews.readStatus(reviewItem) === "reviewed").length;

  return (
    <div className="flex min-h-full flex-col">
      <BranchRunHeader runState={risksRunState} firstRunLabel="Check claims and impact" onRun={onRunRisks} />
      <div className="mx-auto w-full max-w-5xl space-y-8 px-6 py-6">
        <header className="space-y-1">
          <h1 className="text-lg font-medium text-gray-50">
            {redFlags === undefined
              ? "Scanning the diff…"
              : redFlags.redFlags.length + unbackedClaims.length === 0
                ? "Nothing suspicious found"
                : `${redFlags.redFlags.length + unbackedClaims.length} things to look at`}
          </h1>
          {redFlags && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
              {SEVERITY_ORDER.filter((severity) => flagCountBySeverity[severity] > 0).map((severity) => (
                <span key={severity} className="flex items-center gap-1.5 tabular-nums">
                  <SeverityDot severity={severity} />
                  {flagCountBySeverity[severity]} {SEVERITY_LABELS[severity].toLowerCase()}
                </span>
              ))}
              <span>
                in the diff of {redFlags.scannedFileCount} {redFlags.scannedFileCount === 1 ? "file" : "files"}
                {risksRun ? ` · ${unbackedClaims.length} of ${risksRun.claims.length} claims not backed by the diff` : ""}
              </span>
            </p>
          )}
          {reviewItems.length > 0 && (
            <div className="max-w-xs pt-2">
              <ReviewProgress reviewedCount={reviewedCount} totalCount={reviewItems.length} />
            </div>
          )}
          {redFlagsError && <p className="text-sm text-danger-fg">Couldn't scan the diff: {redFlagsError}</p>}
          {isRedFlagsLoading && !redFlags && <p className="text-sm text-fg-muted">Reading the branch's diff…</p>}
        </header>

        {risksRun ? (
          unbackedClaims.length > 0 && (
            <Section title="Said done, not in the diff" count={unbackedClaims.length}>
              <ClaimList claims={unbackedClaims} itemReviews={itemReviews} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
            </Section>
          )
        ) : (
          risksRunState.status !== "running" &&
          risksRunState.status !== "loading" && (
            <p className="text-sm text-fg-muted">
              <span className="text-gray-200">Check claims and impact</span> asks Claude to compare what the agent said it did
              with the diff, and to find existing code the change could break (shown in Impact).
            </p>
          )
        )}

        {flagGroups.map(({ kind, flags }) => (
          <Section
            key={kind}
            title={RED_FLAG_KIND_TEXT[kind].title}
            count={flags.length}
            aside={
              <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                <SeverityDot severity={flags[0]?.severity ?? "low"} />
                {SEVERITY_LABELS[flags[0]?.severity ?? "low"]}
              </span>
            }
          >
            <p className="-mt-1 text-sm text-fg-muted">{RED_FLAG_KIND_TEXT[kind].explanation}</p>
            <ul className="divide-y divide-border-muted rounded-md border border-border-default">
              {flags.map((redFlag) => {
                const reviewItem = redFlagReviewItem(redFlag);
                const reviewStatus = itemReviews.readStatus(reviewItem);
                return (
                <li
                  key={`${redFlag.path}:${redFlag.line}:${redFlag.excerpt}`}
                  className={`space-y-1 px-3 py-2 ${reviewStatus === "reviewed" ? "opacity-60" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <FileLocation filePath={redFlag.path} line={redFlag.line} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
                    </span>
                    <ReviewToggleButton
                      status={reviewStatus}
                      onReviewedChange={(isReviewed) => itemReviews.setReviewed(reviewItem, isReviewed)}
                      size="small"
                    />
                  </div>
                  <p className="overflow-x-auto font-mono text-xs whitespace-pre text-gray-300">
                    {redFlag.line !== null && (
                      <span className={redFlag.isRemovedLine ? "text-[#ff7b72]" : "text-success-fg"}>{redFlag.isRemovedLine ? "− " : "+ "}</span>
                    )}
                    {redFlag.excerpt}
                  </p>
                </li>
                );
              })}
            </ul>
          </Section>
        ))}
        {redFlags?.isTruncated && <p className="text-sm text-fg-muted">Only the first {redFlags.redFlags.length} findings are listed.</p>}

        {backedClaims.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer text-sm font-semibold text-gray-100">
              Claims the diff backs up <span className="ml-1 font-normal text-fg-muted">{backedClaims.length}</span>
            </summary>
            <div className="mt-3">
              <ClaimList claims={backedClaims} itemReviews={itemReviews} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
            </div>
          </details>
        )}
      </div>
    </div>
  );
}

function ClaimList({
  claims,
  itemReviews,
  openableFilePaths,
  onFileOpen,
}: {
  claims: readonly Claim[];
  itemReviews: ItemReviews;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
}) {
  return (
    <ul className="divide-y divide-border-muted rounded-md border border-border-default">
      {claims.map((claim) => {
        const verdictText = CLAIM_VERDICT_TEXT[claim.verdict];
        const reviewItem = claimReviewItem(claim);
        const reviewStatus = itemReviews.readStatus(reviewItem);
        return (
          <li key={claim.claim} className={`space-y-1 px-3 py-2.5 ${reviewStatus === "reviewed" ? "opacity-60" : ""}`}>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-sm font-medium text-gray-100">“{claim.claim}”</span>
              <span className={`text-xs font-medium ${verdictText.className}`}>{verdictText.label}</span>
              <span className="ml-auto text-xs text-fg-muted">{claim.source === "commit" ? "commit message" : "agent's message"}</span>
              <span className="self-center">
                <ReviewToggleButton
                  status={reviewStatus}
                  onReviewedChange={(isReviewed) => itemReviews.setReviewed(reviewItem, isReviewed)}
                  size="small"
                />
              </span>
            </p>
            <p className="text-sm text-fg-muted">{claim.evidence}</p>
            {claim.paths.length > 0 && (
              <p className="flex flex-wrap gap-x-4 gap-y-1">
                {claim.paths.map((claimPath) => (
                  <FileLocation key={claimPath} filePath={claimPath} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
                ))}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function groupFlagsByKind(redFlags: readonly RedFlag[]) {
  const flagsByKind = new Map<RedFlagKind, RedFlag[]>();
  redFlags.forEach((redFlag) => flagsByKind.set(redFlag.kind, [...(flagsByKind.get(redFlag.kind) ?? []), redFlag]));
  // The server sorts by severity, so groups come out most serious first.
  return [...flagsByKind].map(([kind, flags]) => ({ kind, flags }));
}
