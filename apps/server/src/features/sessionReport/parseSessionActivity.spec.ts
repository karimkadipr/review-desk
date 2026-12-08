import { describe, expect, it } from "vitest";
import { isCorrectionMessage, parseSessionActivity } from "./parseSessionActivity";

let timeCounter = 0;
function nextTimestamp() {
  timeCounter += 1;
  return new Date(Date.UTC(2026, 0, 1, 0, 0, timeCounter)).toISOString();
}

function userText(text: string) {
  return JSON.stringify({ type: "user", timestamp: nextTimestamp(), message: { content: text } });
}

function toolUse(id: string, name: string, input: Record<string, unknown>) {
  return JSON.stringify({
    type: "assistant",
    timestamp: nextTimestamp(),
    message: { content: [{ type: "tool_use", id, name, input }] },
  });
}

function toolResult(toolUseId: string, content: string, isError = false) {
  return JSON.stringify({
    type: "user",
    timestamp: nextTimestamp(),
    message: { content: [{ type: "tool_result", tool_use_id: toolUseId, content, is_error: isError }] },
  });
}

describe("isCorrectionMessage", () => {
  it("reads pushback as a correction and a new task as not one", () => {
    expect(isCorrectionMessage("no, keep the old column")).toBe(true);
    expect(isCorrectionMessage("The form still doesn't work after your change")).toBe(true);
    expect(isCorrectionMessage("Add a nightly digest of high-risk sites")).toBe(false);
  });
});

describe("parseSessionActivity", () => {
  it("follows edits, undos, failures and corrections through a session", () => {
    const sessionText = [
      userText("Add a score to the risk form"),
      toolUse("e1", "Edit", { file_path: "/repo/src/risk.ts", old_string: "const a = 1;", new_string: "const a = 2;" }),
      toolResult("e1", "ok"),
      toolUse("b1", "Bash", { command: "pnpm test" }),
      toolResult("b1", "Exit code 1\nFAIL src/risk.test.ts", true),
      toolUse("e2", "Edit", { file_path: "/repo/src/risk.ts", old_string: "missing", new_string: "x" }),
      toolResult("e2", "String to replace not found", true),
      userText("no, that's wrong, keep it at 1"),
      toolUse("e3", "Edit", { file_path: "/repo/src/risk.ts", old_string: "const a = 2;", new_string: "const a = 1;" }),
      toolResult("e3", "ok"),
      toolUse("e4", "Write", { file_path: "/repo/src/new.ts", content: "x" }),
      toolResult("e4", "The user doesn't want to proceed with this tool use."),
    ].join("\n");

    const activity = parseSessionActivity(sessionText, { isHelperAgent: false, since: null });
    expect(activity.turns.map((turn) => [turn.request, turn.isCorrection, turn.editCount, turn.failedCommandCount])).toEqual([
      ["Add a score to the risk form", false, 1, 1],
      ["no, that's wrong, keep it at 1", true, 2, 0],
    ]);
    expect(activity.edits.map((edit) => [edit.filePath, edit.isUndo, edit.isAfterCorrection])).toEqual([
      ["/repo/src/risk.ts", false, false],
      ["/repo/src/risk.ts", true, true],
      ["/repo/src/new.ts", false, true],
    ]);
    expect(activity.failedEditFilePaths).toEqual(["/repo/src/risk.ts"]);
    expect(activity.failedCommands).toMatchObject([{ command: "pnpm test", errorExcerpt: "FAIL src/risk.test.ts" }]);
    expect(activity.rejectedToolCallCount).toBe(1);
  });
});
