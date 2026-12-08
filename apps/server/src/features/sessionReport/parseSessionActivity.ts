import { z } from "zod";
import { cleanMessageText } from "../decisions/readClaudeTranscripts";
import { IDE_CONTEXT_TAG_PATTERN } from "../agentContext/constants";
import {
  CORRECTION_ANYWHERE_PATTERN,
  CORRECTION_START_PATTERN,
  FAILED_EDIT_TOOL_NAMES,
  INTERRUPTION_PATTERN,
  MAXIMUM_COMMAND_CHARACTERS,
  MAXIMUM_ERROR_EXCERPT_CHARACTERS,
  MAXIMUM_REQUEST_CHARACTERS,
  REJECTED_TOOL_USE_PATTERN,
  SHELL_TOOL_NAMES,
} from "./constants";

export type ActivityTurn = {
  timestamp: string;
  request: string;
  isCorrection: boolean;
  wasInterrupted: boolean;
  editedFilePaths: string[];
  editCount: number;
  failedCommandCount: number;
};

export type ActivityEdit = {
  filePath: string;
  timestamp: string;
  isAfterCorrection: boolean;
  isUndo: boolean;
};

export type ActivityFailedCommand = { command: string; errorExcerpt: string; timestamp: string };

export type SessionActivity = {
  title: string | null;
  turns: ActivityTurn[];
  edits: ActivityEdit[];
  failedEditFilePaths: string[];
  failedCommands: ActivityFailedCommand[];
  interruptionCount: number;
  rejectedToolCallCount: number;
};

const contentBlockSchema = z
  .object({
    type: z.string(),
    text: z.string().optional(),
    id: z.string().optional(),
    name: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
    tool_use_id: z.string().optional(),
    is_error: z.boolean().optional(),
    content: z.unknown().optional(),
  })
  .passthrough();

const sessionRecordSchema = z.object({
  type: z.enum(["user", "assistant"]),
  timestamp: z.string(),
  isMeta: z.boolean().optional(),
  isCompactSummary: z.boolean().optional(),
  isVisibleInTranscriptOnly: z.boolean().optional(),
  message: z.object({ content: z.union([z.string(), z.array(contentBlockSchema)]) }),
});

const titleRecordSchema = z.object({ type: z.literal("ai-title"), aiTitle: z.string() });

type ContentBlock = z.infer<typeof contentBlockSchema>;
type ToolCall = { name: string; input: Record<string, unknown>; turn: ActivityTurn | null };
type EditReplacement = { oldText: string; newText: string };

function shorten(text: string, maximumCharacters: number) {
  const singleSpacedText = text.replace(/\s+/g, " ").trim();
  return singleSpacedText.length > maximumCharacters ? `${singleSpacedText.slice(0, maximumCharacters - 1)}…` : singleSpacedText;
}

function readToolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((contentPart) =>
      typeof contentPart === "object" && contentPart !== null && "text" in contentPart && typeof contentPart.text === "string"
        ? contentPart.text
        : "",
    )
    .join("\n");
}

function readFilePath(input: Record<string, unknown>) {
  const filePath = input.file_path ?? input.notebook_path;
  return typeof filePath === "string" && filePath !== "" ? filePath : null;
}

function readReplacements(toolName: string, input: Record<string, unknown>): EditReplacement[] {
  if (toolName === "Edit" && typeof input.old_string === "string" && typeof input.new_string === "string") {
    return [{ oldText: input.old_string, newText: input.new_string }];
  }
  if (toolName === "MultiEdit" && Array.isArray(input.edits)) {
    return input.edits.flatMap((edit: unknown) => {
      if (typeof edit !== "object" || edit === null) return [];
      const { old_string: oldText, new_string: newText } = edit as Record<string, unknown>;
      return typeof oldText === "string" && typeof newText === "string" ? [{ oldText, newText }] : [];
    });
  }
  return [];
}

export function isCorrectionMessage(requestText: string) {
  return CORRECTION_START_PATTERN.test(requestText.trim()) || CORRECTION_ANYWHERE_PATTERN.test(requestText);
}

// Follows one Claude Code session in order: what the developer asked, what the agent edited in reply, which edits
// took back an earlier one, and which commands and edits failed. A helper agent's file has no requests of its own.
export function parseSessionActivity(sessionText: string, { isHelperAgent, since }: { isHelperAgent: boolean; since: Date | null }) {
  const activity: SessionActivity = {
    title: null,
    turns: [],
    edits: [],
    failedEditFilePaths: [],
    failedCommands: [],
    interruptionCount: 0,
    rejectedToolCallCount: 0,
  };
  const toolCallById = new Map<string, ToolCall>();
  const replacementsByFilePath = new Map<string, EditReplacement[]>();
  const editByToolUseId = new Map<string, ActivityEdit>();
  let currentTurn: ActivityTurn | null = null;
  const isInRange = (timestamp: string) => since === null || new Date(timestamp) >= since;

  sessionText.split(/\r?\n/).forEach((recordLine) => {
    if (!recordLine.startsWith("{")) return;
    let recordValue: unknown;
    try {
      recordValue = JSON.parse(recordLine);
    } catch {
      return;
    }
    const titleRecord = titleRecordSchema.safeParse(recordValue);
    if (titleRecord.success) {
      activity.title = titleRecord.data.aiTitle;
      return;
    }
    const parsedRecord = sessionRecordSchema.safeParse(recordValue);
    if (!parsedRecord.success) return;
    const sessionRecord = parsedRecord.data;
    const { content } = sessionRecord.message;
    const isRecordInRange = isInRange(sessionRecord.timestamp);

    if (sessionRecord.type === "user") {
      const contentBlocks = typeof content === "string" ? [] : content;
      const toolResults = contentBlocks.filter((contentBlock) => contentBlock.type === "tool_result");
      if (toolResults.length > 0) {
        if (isRecordInRange) toolResults.forEach((toolResult) => readToolResult(toolResult, sessionRecord.timestamp));
        return;
      }
      if (isHelperAgent || sessionRecord.isMeta || sessionRecord.isCompactSummary || sessionRecord.isVisibleInTranscriptOnly) return;
      const typedText =
        typeof content === "string"
          ? content
          : contentBlocks.filter((contentBlock) => contentBlock.type === "text").map((contentBlock) => contentBlock.text ?? "").join("\n");
      if (INTERRUPTION_PATTERN.test(typedText)) {
        if (currentTurn) currentTurn.wasInterrupted = true;
        if (isRecordInRange) activity.interruptionCount += 1;
        return;
      }
      const requestText = cleanMessageText(typedText.replace(IDE_CONTEXT_TAG_PATTERN, ""));
      if (requestText === "") return;
      // The agent must have done something for a message to correct it.
      const hasAgentWorked = currentTurn !== null && (currentTurn.editCount > 0 || currentTurn.failedCommandCount > 0);
      currentTurn = {
        timestamp: sessionRecord.timestamp,
        request: shorten(requestText, MAXIMUM_REQUEST_CHARACTERS),
        isCorrection: hasAgentWorked && isCorrectionMessage(requestText),
        wasInterrupted: false,
        editedFilePaths: [],
        editCount: 0,
        failedCommandCount: 0,
      };
      if (isRecordInRange) activity.turns.push(currentTurn);
      return;
    }

    if (typeof content === "string") return;
    content.forEach((contentBlock) => {
      if (contentBlock.type !== "tool_use" || !contentBlock.name || !contentBlock.id) return;
      const input = contentBlock.input ?? {};
      toolCallById.set(contentBlock.id, { name: contentBlock.name, input, turn: currentTurn });
      if (!FAILED_EDIT_TOOL_NAMES.has(contentBlock.name)) return;
      const filePath = readFilePath(input);
      if (filePath === null) return;
      const replacements = readReplacements(contentBlock.name, input);
      const earlierReplacements = replacementsByFilePath.get(filePath) ?? [];
      // An undo puts back exactly what an earlier edit of the same file took out.
      const isUndo = replacements.some((replacement) =>
        replacement.oldText.trim() !== "" &&
        earlierReplacements.some(
          (earlierReplacement) => earlierReplacement.newText === replacement.oldText && earlierReplacement.oldText === replacement.newText,
        ),
      );
      replacementsByFilePath.set(filePath, [...earlierReplacements, ...replacements]);
      if (!isRecordInRange) return;
      const edit: ActivityEdit = {
        filePath,
        timestamp: sessionRecord.timestamp,
        isAfterCorrection: currentTurn?.isCorrection ?? false,
        isUndo,
      };
      activity.edits.push(edit);
      editByToolUseId.set(contentBlock.id, edit);
      if (currentTurn) {
        currentTurn.editCount += 1;
        if (!currentTurn.editedFilePaths.includes(filePath)) currentTurn.editedFilePaths.push(filePath);
      }
    });
  });

  function readToolResult(toolResult: ContentBlock, timestamp: string) {
    const toolCall = toolResult.tool_use_id ? toolCallById.get(toolResult.tool_use_id) : undefined;
    const resultText = readToolResultText(toolResult.content);
    if (REJECTED_TOOL_USE_PATTERN.test(resultText)) {
      activity.rejectedToolCallCount += 1;
      return;
    }
    if (!toolResult.is_error || !toolCall) return;
    if (SHELL_TOOL_NAMES.has(toolCall.name) && typeof toolCall.input.command === "string") {
      activity.failedCommands.push({
        command: shorten(toolCall.input.command, MAXIMUM_COMMAND_CHARACTERS),
        errorExcerpt: shorten(resultText.replace(/^Exit code \d+\s*/i, ""), MAXIMUM_ERROR_EXCERPT_CHARACTERS),
        timestamp,
      });
      if (toolCall.turn) toolCall.turn.failedCommandCount += 1;
      return;
    }
    if (FAILED_EDIT_TOOL_NAMES.has(toolCall.name)) {
      const filePath = readFilePath(toolCall.input);
      if (filePath) activity.failedEditFilePaths.push(filePath);
      // An edit that didn't apply changed nothing: it is a failed edit, not an edit.
      const failedEdit = toolResult.tool_use_id ? editByToolUseId.get(toolResult.tool_use_id) : undefined;
      if (failedEdit) {
        activity.edits = activity.edits.filter((edit) => edit !== failedEdit);
        if (toolCall.turn) toolCall.turn.editCount = Math.max(toolCall.turn.editCount - 1, 0);
      }
    }
  }

  return activity;
}
