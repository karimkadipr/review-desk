import type {
  Decision,
  DecisionAnswer,
  DecisionEdge,
  DecisionLogEntry,
  DecisionsAnswer,
} from "@reviewdesk/shared";
import { isSnippetInDiff } from "../learn/isSnippetInDiff";
import { FALLBACK_DECISION_AREA, MAXIMUM_DECISIONS } from "./constants";
import type { TranscriptMessage } from "./readClaudeTranscripts";

type BuildDecisionsInput = {
  decisionsAnswer: DecisionsAnswer;
  logEntries: readonly DecisionLogEntry[];
  transcriptMessages: readonly TranscriptMessage[];
  diffTextByPath: ReadonlyMap<string, string>;
  isInferringFromDiff: boolean;
};

// Lowercase, straight quotes, one space: a quote that differs only in typography still counts as found.
function normalizeQuoteText(text: string) {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

// A quote may skip words with "..." or "…"; every piece must be in the same message, in order.
function findQuoteInText(quote: string, text: string) {
  const quotePieces = normalizeQuoteText(quote)
    .replace(/^["'`]+|["'`]+$/g, "")
    .split(/\s*(?:\.\.\.|…)\s*/)
    .filter((quotePiece) => quotePiece.length > 0);
  if (quotePieces.length === 0) return false;
  const normalizedText = normalizeQuoteText(text);
  let searchFromIndex = 0;
  return quotePieces.every((quotePiece) => {
    const pieceIndex = normalizedText.indexOf(quotePiece, searchFromIndex);
    if (pieceIndex === -1) return false;
    searchFromIndex = pieceIndex + quotePiece.length;
    return true;
  });
}

function findEvidenceMessage(
  evidence: string,
  transcriptMessages: readonly TranscriptMessage[],
) {
  return transcriptMessages.find((transcriptMessage) =>
    findQuoteInText(evidence, transcriptMessage.text),
  );
}

// Inferred evidence is a line from the diff, optionally prefixed by "path:line"; a bare "path:line" of a sent file counts.
function isEvidenceInDiff(
  evidence: string,
  decisionFiles: readonly string[],
  diffTextByPath: ReadonlyMap<string, string>,
) {
  const locationMatch = /^\s*([^\s:]+):(\d+)\s*[-:]?\s*(.*)$/s.exec(evidence);
  const quotedCode = (locationMatch ? (locationMatch[3] ?? "") : evidence)
    .replace(/^[`"']+|[`"']+$/g, "")
    .trim();
  if (quotedCode === "")
    return locationMatch !== null && diffTextByPath.has(locationMatch[1] ?? "");

  const candidatePaths = [locationMatch?.[1], ...decisionFiles].filter(
    (candidatePath): candidatePath is string =>
      candidatePath !== undefined && diffTextByPath.has(candidatePath),
  );
  const searchedPaths =
    candidatePaths.length > 0 ? candidatePaths : [...diffTextByPath.keys()];
  return searchedPaths.some((searchedPath) =>
    isSnippetInDiff(quotedCode, diffTextByPath.get(searchedPath) ?? ""),
  );
}

function buildDecisionFromLogEntry(logEntry: DecisionLogEntry): Decision {
  return {
    id: logEntry.id,
    title: logEntry.title,
    question: logEntry.question,
    chosen: logEntry.chosen,
    alternatives: logEntry.alternatives
      .slice(0, 3)
      .map((option) => ({ option, whyRejected: "" })),
    reason: logEntry.reason,
    files: logEntry.files,
    area: FALLBACK_DECISION_AREA,
    risk: logEntry.risk,
    source: "log",
    evidence: logEntry.reason || logEntry.chosen,
    timestamp: logEntry.timestamp ?? null,
    isEvidenceVerified: true,
  };
}

// Claude shortens and connects; the server decides what is true. A "log" decision must match a log line, and keeps
// that line's risk, files and time. A transcript quote must be found in a message, which also dates the decision.
// Inferred decisions are dropped while the log exists. Log entries Claude left out are added back as written.
export function buildDecisions({
  decisionsAnswer,
  logEntries,
  transcriptMessages,
  diffTextByPath,
  isInferringFromDiff,
}: BuildDecisionsInput) {
  const logEntryById = new Map(
    logEntries.map((logEntry) => [logEntry.id, logEntry]),
  );
  const usedDecisionIds = new Set<string>();
  const renamedIdByAnswerId = new Map<string, string>();
  const logDecisions: Decision[] = [];
  const otherDecisions: Decision[] = [];
  let droppedDecisionCount = 0;

  function claimUniqueId(answerId: string) {
    let uniqueId = answerId;
    // Log ids are reserved, so a non-log decision can never take the id a log entry needs.
    const isTaken = (candidateId: string) =>
      usedDecisionIds.has(candidateId) || logEntryById.has(candidateId);
    for (let suffix = 2; isTaken(uniqueId); suffix += 1)
      uniqueId = `${answerId}-${suffix}`;
    usedDecisionIds.add(uniqueId);
    if (!renamedIdByAnswerId.has(answerId) && !logEntryById.has(answerId))
      renamedIdByAnswerId.set(answerId, uniqueId);
    return uniqueId;
  }

  decisionsAnswer.decisions.forEach((decisionAnswer: DecisionAnswer) => {
    if (decisionAnswer.source === "log") {
      const logEntry = logEntryById.get(decisionAnswer.id);
      if (logEntry === undefined || usedDecisionIds.has(logEntry.id)) {
        droppedDecisionCount += 1;
        return;
      }
      usedDecisionIds.add(logEntry.id);
      renamedIdByAnswerId.set(logEntry.id, logEntry.id);
      logDecisions.push({
        ...decisionAnswer,
        risk: logEntry.risk,
        files:
          logEntry.files.length > 0 ? logEntry.files : decisionAnswer.files,
        timestamp: logEntry.timestamp ?? null,
        isEvidenceVerified: true,
      });
      return;
    }

    if (
      decisionAnswer.source === "transcript" &&
      transcriptMessages.length > 0
    ) {
      const evidenceMessage = findEvidenceMessage(
        decisionAnswer.evidence,
        transcriptMessages,
      );
      otherDecisions.push({
        ...decisionAnswer,
        id: claimUniqueId(decisionAnswer.id),
        timestamp: evidenceMessage?.timestamp ?? null,
        isEvidenceVerified: evidenceMessage !== undefined,
      });
      return;
    }

    // An inferred decision, or a "transcript" one when no transcript was sent, which can only have come from the diff.
    if (!isInferringFromDiff) {
      droppedDecisionCount += 1;
      return;
    }
    otherDecisions.push({
      ...decisionAnswer,
      id: claimUniqueId(decisionAnswer.id),
      source: "inferred",
      timestamp: null,
      isEvidenceVerified: isEvidenceInDiff(
        decisionAnswer.evidence,
        decisionAnswer.files,
        diffTextByPath,
      ),
    });
  });

  logEntries.forEach((logEntry) => {
    if (usedDecisionIds.has(logEntry.id)) return;
    usedDecisionIds.add(logEntry.id);
    renamedIdByAnswerId.set(logEntry.id, logEntry.id);
    logDecisions.push(buildDecisionFromLogEntry(logEntry));
  });

  // Every log entry stays, even past the cap; the other sources fill what room is left.
  const keptOtherDecisions = otherDecisions.slice(
    0,
    Math.max(0, MAXIMUM_DECISIONS - logDecisions.length),
  );
  droppedDecisionCount += otherDecisions.length - keptOtherDecisions.length;
  const decisions = [...logDecisions, ...keptOtherDecisions];

  const keptDecisionIds = new Set(decisions.map((decision) => decision.id));
  const edgeKeys = new Set<string>();
  const edges: DecisionEdge[] = [];
  decisionsAnswer.edges.forEach((answerEdge) => {
    const fromId = renamedIdByAnswerId.get(answerEdge.from) ?? answerEdge.from;
    const toId = renamedIdByAnswerId.get(answerEdge.to) ?? answerEdge.to;
    // One edge per pair: "A led_to B" and "B depends_on A" say the same thing, and both would draw a loop.
    const pairKey = [fromId, toId].sort().join("\0");
    if (
      fromId === toId ||
      !keptDecisionIds.has(fromId) ||
      !keptDecisionIds.has(toId) ||
      edgeKeys.has(pairKey)
    )
      return;
    edgeKeys.add(pairKey);
    edges.push({ from: fromId, to: toId, type: answerEdge.type });
  });

  return { decisions, edges, droppedDecisionCount };
}
