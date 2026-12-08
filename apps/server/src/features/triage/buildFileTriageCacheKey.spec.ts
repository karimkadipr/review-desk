import { describe, expect, it } from "vitest";
import type { AgentRequest, FileAgentContext } from "@reviewdesk/shared";
import type { WorkingTreeChange } from "../../git/types";
import { buildFileTriageCacheKey } from "./buildFileTriageCacheKey";

const workingTreeChange = {
  path: "src/a.ts",
  previousPath: null,
  changeKind: "modified",
  diffHash: "hash",
} as WorkingTreeChange;

function request(text: string, timestamp: string): AgentRequest {
  return { text, timestamp, sessionTitle: null };
}

const fileAgentContext: FileAgentContext = {
  path: "src/a.ts",
  requests: [request("Add retries", "2026-12-07T10:00:00Z")],
  agentNotes: [],
  helperAgentTasks: [],
  editCount: 1,
  lastEditedAt: "2026-12-07T10:05:00Z",
};

describe("buildFileTriageCacheKey", () => {
  const baseTask = [request("Add retries", "2026-12-07T10:00:00Z")];
  const keyFor = (taskRequests?: AgentRequest[], context: FileAgentContext | null = fileAgentContext) =>
    buildFileTriageCacheKey({ workingTreeChange, modelName: undefined, fileAgentContext: context ?? undefined, taskRequests });

  it("ignores messages sent after the file's last edit, but not earlier ones", () => {
    expect(keyFor([...baseTask, request("Now the docs", "2026-12-07T11:00:00Z")])).toBe(keyFor(baseTask));
    expect(keyFor([request("Make it fast", "2026-12-07T09:00:00Z"), ...baseTask])).not.toBe(keyFor(baseTask));
  });

  it("re-scores a file without recorded edits whenever the task changes, and keeps the diff-only key without history", () => {
    expect(keyFor([...baseTask, request("Now the docs", "2026-12-07T11:00:00Z")], null)).not.toBe(keyFor(baseTask, null));
    expect(keyFor(undefined, null)).not.toBe(keyFor(baseTask, null));
  });

  it("re-scores every file when the reviewer's rules change, and keeps the old keys while there are none", () => {
    const keyWithRules = (triageRulesText: string) =>
      buildFileTriageCacheKey({ workingTreeChange, modelName: undefined, taskRequests: undefined, triageRulesText });
    expect(keyWithRules("")).toBe(keyFor(undefined, null));
    expect(keyWithRules("UI-only changes score 1-3.")).not.toBe(keyWithRules(""));
    expect(keyWithRules("UI-only changes score 1-3.")).not.toBe(keyWithRules("UI-only changes score 1."));
  });
});
