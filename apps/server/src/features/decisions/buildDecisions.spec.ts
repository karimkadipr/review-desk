import { describe, expect, it } from "vitest";
import type { DecisionAnswer, DecisionLogEntry } from "@reviewdesk/shared";
import { buildDecisions } from "./buildDecisions";

function createAnswer(
  overrides: Partial<DecisionAnswer> & Pick<DecisionAnswer, "id" | "source">,
): DecisionAnswer {
  return {
    title: `Title ${overrides.id}`,
    question: "Why?",
    chosen: "This",
    alternatives: [],
    reason: "Because",
    files: [],
    area: "API",
    risk: "low",
    evidence: "",
    ...overrides,
  };
}

const logEntry: DecisionLogEntry = {
  id: "use-postgres",
  title: "Use Postgres for storage of every record",
  question: "Which database?",
  chosen: "Postgres",
  alternatives: ["SQLite"],
  reason: "Needs row locking",
  files: ["src/db.ts"],
  risk: "high",
  timestamp: "2026-12-05T09:00:00Z",
};

describe("buildDecisions", () => {
  it("keeps the log's risk, files and time, drops unknown log ids and inferred ones while the log exists, and restores missed log entries", () => {
    const missedLogEntry: DecisionLogEntry = {
      ...logEntry,
      id: "missed",
      title: "Missed one",
      files: [],
      timestamp: undefined,
    };
    const result = buildDecisions({
      decisionsAnswer: {
        decisions: [
          createAnswer({
            id: "use-postgres",
            source: "log",
            risk: "low",
            files: ["other.ts"],
            title: "Postgres storage",
          }),
          createAnswer({ id: "made-up", source: "log" }),
          createAnswer({ id: "guess", source: "inferred", evidence: "x" }),
        ],
        edges: [
          { from: "use-postgres", to: "missed", type: "led_to" },
          { from: "use-postgres", to: "made-up", type: "led_to" },
          { from: "use-postgres", to: "use-postgres", type: "led_to" },
          { from: "missed", to: "use-postgres", type: "depends_on" },
        ],
      },
      logEntries: [logEntry, missedLogEntry],
      transcriptMessages: [],
      diffTextByPath: new Map(),
      isInferringFromDiff: false,
    });

    expect(result.decisions).toEqual([
      expect.objectContaining({
        id: "use-postgres",
        title: "Postgres storage",
        risk: "high",
        files: ["src/db.ts"],
        timestamp: "2026-12-05T09:00:00Z",
        isEvidenceVerified: true,
      }),
      expect.objectContaining({
        id: "missed",
        title: "Missed one",
        area: "Other",
        source: "log",
        timestamp: null,
      }),
    ]);
    expect(result.droppedDecisionCount).toBe(2);
    expect(result.edges).toEqual([
      { from: "use-postgres", to: "missed", type: "led_to" },
    ]);
  });

  it("dates a transcript decision by the message holding its quote, and flags a quote it can't find", () => {
    const result = buildDecisions({
      decisionsAnswer: {
        decisions: [
          createAnswer({
            id: "queue",
            source: "transcript",
            evidence: "“Let’s use SKIP LOCKED … for the queue”",
          }),
          createAnswer({
            id: "queue",
            source: "transcript",
            evidence: "never said",
          }),
        ],
        edges: [{ from: "queue", to: "queue-2", type: "depends_on" }],
      },
      logEntries: [],
      transcriptMessages: [
        { timestamp: "2026-12-05T10:00:00Z", role: "user", text: "Hello" },
        {
          timestamp: "2026-12-05T11:00:00Z",
          role: "assistant",
          text: "OK. Let's use   SKIP LOCKED with a worker for the queue.",
        },
      ],
      diffTextByPath: new Map(),
      isInferringFromDiff: true,
    });

    expect(result.decisions).toEqual([
      expect.objectContaining({
        id: "queue",
        timestamp: "2026-12-05T11:00:00Z",
        isEvidenceVerified: true,
      }),
      expect.objectContaining({
        id: "queue-2",
        timestamp: null,
        isEvidenceVerified: false,
      }),
    ]);
    expect(result.edges).toEqual([
      { from: "queue", to: "queue-2", type: "depends_on" },
    ]);
  });

  it("checks inferred evidence against the diff, with or without a path:line prefix", () => {
    const diffTextByPath = new Map([
      [
        "src/retry.ts",
        '@@ -0,0 +1,2 @@\n+import pRetry from "p-retry";\n+await pRetry(run);\n',
      ],
    ]);
    const result = buildDecisions({
      decisionsAnswer: {
        decisions: [
          createAnswer({
            id: "a",
            source: "inferred",
            evidence: 'src/retry.ts:1 import pRetry from "p-retry";',
          }),
          createAnswer({
            id: "b",
            source: "inferred",
            evidence: "`await pRetry(run);`",
            files: ["src/retry.ts"],
          }),
          createAnswer({
            id: "c",
            source: "inferred",
            evidence: "await retryForever();",
          }),
          createAnswer({
            id: "d",
            source: "transcript",
            evidence: "no transcript was sent",
          }),
        ],
        edges: [],
      },
      logEntries: [],
      transcriptMessages: [],
      diffTextByPath,
      isInferringFromDiff: true,
    });

    expect(
      result.decisions.map((decision) => [
        decision.id,
        decision.source,
        decision.isEvidenceVerified,
      ]),
    ).toEqual([
      ["a", "inferred", true],
      ["b", "inferred", true],
      ["c", "inferred", false],
      ["d", "inferred", false],
    ]);
  });

  it("keeps every log entry past the cap of 25 and drops the other decisions instead", () => {
    const logEntries = Array.from({ length: 26 }, (_, entryIndex) => ({
      ...logEntry,
      id: `log-${entryIndex}`,
    }));
    const result = buildDecisions({
      decisionsAnswer: {
        decisions: [
          createAnswer({ id: "t", source: "transcript", evidence: "hi" }),
        ],
        edges: [],
      },
      logEntries,
      transcriptMessages: [
        { timestamp: "2026-12-05T10:00:00Z", role: "user", text: "hi" },
      ],
      diffTextByPath: new Map(),
      isInferringFromDiff: false,
    });
    expect(result.decisions).toHaveLength(26);
    expect(result.droppedDecisionCount).toBe(1);
  });
});
