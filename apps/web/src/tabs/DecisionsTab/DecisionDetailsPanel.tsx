import type { Decision, DecisionEdge } from "@reviewdesk/shared";
import {
  DECISION_EDGE_TYPE_LABELS,
  DECISION_RISK_DOT_CLASS_NAMES,
  DECISION_RISK_LABELS,
  DECISION_SOURCE_LABELS,
} from "../../decisions/constants";

type DecisionDetailsPanelProps = {
  decision: Decision;
  decisions: readonly Decision[];
  edges: readonly DecisionEdge[];
  changedFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onDecisionSelect: (decisionId: string) => void;
  onClose: () => void;
};

export function DecisionDetailsPanel({
  decision,
  decisions,
  edges,
  changedFilePaths,
  onFileOpen,
  onDecisionSelect,
  onClose,
}: DecisionDetailsPanelProps) {
  const decisionTitleById = new Map(
    decisions.map((otherDecision) => [otherDecision.id, otherDecision.title]),
  );
  const linkedDecisions = edges.flatMap((decisionEdge) => {
    if (
      decisionEdge.from === decision.id &&
      decisionTitleById.has(decisionEdge.to)
    ) {
      return [
        {
          label: DECISION_EDGE_TYPE_LABELS[decisionEdge.type],
          otherId: decisionEdge.to,
        },
      ];
    }
    if (
      decisionEdge.to === decision.id &&
      decisionTitleById.has(decisionEdge.from)
    ) {
      return [
        {
          label: `${DECISION_EDGE_TYPE_LABELS[decisionEdge.type]} (from)`,
          otherId: decisionEdge.from,
        },
      ];
    }
    return [];
  });

  return (
    <aside className="flex w-[26rem] shrink-0 flex-col overflow-y-auto border-l border-gray-800 bg-gray-900">
      <div className="flex items-start gap-2 border-b border-gray-800 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-gray-100">{decision.title}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-400">
            <span className="flex items-center gap-1">
              <span
                className={`h-2 w-2 rounded-full ${DECISION_RISK_DOT_CLASS_NAMES[decision.risk]}`}
              />
              {DECISION_RISK_LABELS[decision.risk]}
            </span>
            <span>· {decision.area}</span>
            <span>· {DECISION_SOURCE_LABELS[decision.source]}</span>
            {decision.timestamp && (
              <span>· {new Date(decision.timestamp).toLocaleString()}</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded px-2 text-gray-500 hover:bg-gray-800 hover:text-gray-200"
        >
          ×
        </button>
      </div>

      <div className="space-y-5 px-4 py-4 text-sm">
        <DecisionFork decision={decision} />

        {decision.reason && (
          <section>
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-gray-400 uppercase">
              Why
            </h3>
            <p className="text-gray-200">{decision.reason}</p>
          </section>
        )}

        <section>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-gray-400 uppercase">
            Files
          </h3>
          {decision.files.length === 0 ? (
            <p className="text-gray-400">None named.</p>
          ) : (
            <ul className="space-y-0.5">
              {decision.files.map((filePath) => (
                <li key={filePath} className="font-mono text-xs break-all">
                  {changedFilePaths.has(filePath) ? (
                    <button
                      type="button"
                      onClick={() => onFileOpen(filePath)}
                      className="text-left text-blue-400 hover:underline"
                    >
                      {filePath}
                    </button>
                  ) : (
                    <span
                      className="text-gray-400"
                      title="Not changed in the working tree"
                    >
                      {filePath}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-gray-400 uppercase">
            Evidence
          </h3>
          <blockquote className="border-l-2 border-gray-700 pl-3 font-mono text-xs whitespace-pre-wrap text-gray-300">
            {decision.evidence || "—"}
          </blockquote>
          {!decision.isEvidenceVerified && (
            <p className="mt-1 text-xs text-amber-400">
              This quote wasn't found in the{" "}
              {decision.source === "transcript" ? "session transcript" : "diff"}
              , so Claude may have paraphrased or invented it. Treat this
              decision as a guess.
            </p>
          )}
        </section>

        {linkedDecisions.length > 0 && (
          <section>
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-gray-400 uppercase">
              Linked decisions
            </h3>
            <ul className="space-y-0.5">
              {linkedDecisions.map((linkedDecision) => (
                <li key={`${linkedDecision.label}:${linkedDecision.otherId}`}>
                  <span className="text-gray-400">
                    {linkedDecision.label}:{" "}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDecisionSelect(linkedDecision.otherId)}
                    className="text-blue-400 hover:underline"
                  >
                    {decisionTitleById.get(linkedDecision.otherId)}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

// The question at the top, branching to every option: the chosen one highlighted, rejected ones grayed with their reason.
function DecisionFork({ decision }: { decision: Decision }) {
  const forkOptions = [
    { option: decision.chosen, whyRejected: "", isChosen: true },
    ...decision.alternatives.map((alternative) => ({
      ...alternative,
      isChosen: false,
    })),
  ];
  const sideInsetPercent = 50 / forkOptions.length;

  return (
    <section aria-label="Decision fork">
      <div className="mx-auto w-fit max-w-full rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-center font-medium text-gray-100 shadow-sm">
        {decision.question || "What was decided?"}
      </div>
      <div className="mx-auto h-4 w-px bg-gray-600" />
      <div className="relative">
        {forkOptions.length > 1 && (
          <div
            className="absolute top-0 h-px bg-gray-600"
            style={{
              left: `${sideInsetPercent}%`,
              right: `${sideInsetPercent}%`,
            }}
          />
        )}
        <ul className="flex gap-2">
          {forkOptions.map((forkOption) => (
            <li
              key={`${forkOption.isChosen}:${forkOption.option}`}
              className="flex min-w-0 flex-1 flex-col items-center"
            >
              <div
                className={`h-4 w-px ${forkOption.isChosen ? "bg-green-600" : "bg-gray-700"}`}
              />
              <div
                className={`w-full rounded-md border px-2 py-1.5 text-xs ${
                  forkOption.isChosen
                    ? "border-2 border-green-600 bg-green-950/50 font-medium text-green-100"
                    : "border-gray-700 bg-gray-800/50 text-gray-500"
                }`}
              >
                {forkOption.isChosen && (
                  <span className="mb-0.5 block text-[0.65rem] font-semibold text-green-400 uppercase">
                    Chosen
                  </span>
                )}
                <span className={forkOption.isChosen ? "" : "line-through"}>
                  {forkOption.option}
                </span>
                {forkOption.whyRejected && (
                  <span className="mt-1 block text-gray-400">
                    {forkOption.whyRejected}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
      {decision.alternatives.length === 0 && (
        <p className="mt-2 text-center text-xs text-gray-400">
          No alternatives are recorded in the sources.
        </p>
      )}
    </section>
  );
}
