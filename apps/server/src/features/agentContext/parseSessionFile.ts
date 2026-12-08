import { z } from "zod";
import { cleanMessageText } from "../decisions/readClaudeTranscripts";
import {
  AGENT_EDIT_TOOL_NAMES,
  HELPER_AGENT_TOOL_NAMES,
  IDE_CONTEXT_TAG_PATTERN,
  MAXIMUM_AGENT_NOTE_CHARACTERS,
  MAXIMUM_HELPER_AGENT_TASK_CHARACTERS,
  MAXIMUM_REQUEST_CHARACTERS,
  MINIMUM_AGENT_NOTE_CHARACTERS,
  PROCESS_NARRATION_PATTERN,
} from "./constants";

export type SessionRequest = { text: string; timestamp: string };

// What was going on when a helper agent was started, so its edits can be traced back to the developer's message.
export type HelperAgentLaunch = { request: SessionRequest | null; task: string | null };

export type SessionEdit = {
  // As the tool recorded it: usually absolute, in the platform's own form.
  filePath: string;
  timestamp: string;
  request: SessionRequest | null;
  agentNote: string | null;
  helperAgentTask: string | null;
};

export type ParsedSession = {
  title: string | null;
  requests: SessionRequest[];
  edits: SessionEdit[];
  helperAgentLaunchByToolUseId: Map<string, HelperAgentLaunch>;
};

const contentBlockSchema = z
  .object({
    type: z.string(),
    text: z.string().optional(),
    id: z.string().optional(),
    name: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

// Only the fields read here; anything else in a record, and every other record type, is ignored.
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

function shorten(text: string, maximumCharacters: number) {
  const singleSpacedText = text.replace(/\s+/g, " ").trim();
  return singleSpacedText.length > maximumCharacters
    ? `${singleSpacedText.slice(0, maximumCharacters - 1)}…`
    : singleSpacedText;
}

// Text the developer typed. Tool results also arrive as "user" records, and are not requests.
function readTypedText(content: string | ContentBlock[]) {
  if (typeof content === "string") return content;
  if (content.some((contentBlock) => contentBlock.type === "tool_result")) return "";
  return content
    .filter((contentBlock) => contentBlock.type === "text")
    .map((contentBlock) => contentBlock.text ?? "")
    .join("\n");
}

// Words about the change, or null for commentary about the agent's own process.
function readAgentNote(text: string) {
  const agentNote = shorten(text, MAXIMUM_AGENT_NOTE_CHARACTERS);
  if (agentNote.length < MINIMUM_AGENT_NOTE_CHARACTERS || PROCESS_NARRATION_PATTERN.test(agentNote)) return null;
  return agentNote;
}

function readEditedFilePath(contentBlock: ContentBlock) {
  const input = contentBlock.input ?? {};
  const filePath = input.file_path ?? input.notebook_path;
  return typeof filePath === "string" && filePath !== "" ? filePath : null;
}

// Cheap test before JSON.parse: most lines of a session file are large records of other types.
function mayBeMessageRecord(recordLine: string) {
  return recordLine.includes('"type":"user"') || recordLine.includes('"type":"assistant"') ||
    recordLine.includes('"type":"ai-title"');
}

// Reads one Claude Code session file in order, remembering the latest request and the agent's latest words, and
// attaching both to every file edit. A helper agent's own file passes the launch that started it: the prompt it was
// given is the parent agent's wording, not the developer's, so it never becomes a request.
export function parseSessionFile(sessionText: string, helperAgentLaunch?: HelperAgentLaunch): ParsedSession {
  const parsedSession: ParsedSession = {
    title: null,
    requests: [],
    edits: [],
    helperAgentLaunchByToolUseId: new Map(),
  };
  let currentRequest = helperAgentLaunch?.request ?? null;
  let latestAgentNote: string | null = null;

  sessionText.split(/\r?\n/).forEach((recordLine) => {
    if (!recordLine.startsWith("{") || !mayBeMessageRecord(recordLine)) return;
    let recordValue: unknown;
    try {
      recordValue = JSON.parse(recordLine);
    } catch {
      return;
    }

    const titleRecord = titleRecordSchema.safeParse(recordValue);
    if (titleRecord.success) {
      parsedSession.title = titleRecord.data.aiTitle;
      return;
    }
    const parsedRecord = sessionRecordSchema.safeParse(recordValue);
    if (!parsedRecord.success) return;
    const sessionRecord = parsedRecord.data;

    if (sessionRecord.type === "user") {
      if (helperAgentLaunch || sessionRecord.isMeta || sessionRecord.isCompactSummary ||
        sessionRecord.isVisibleInTranscriptOnly) return;
      const requestText = cleanMessageText(readTypedText(sessionRecord.message.content).replace(IDE_CONTEXT_TAG_PATTERN, ""));
      if (requestText === "") return;
      currentRequest = { text: shorten(requestText, MAXIMUM_REQUEST_CHARACTERS), timestamp: sessionRecord.timestamp };
      parsedSession.requests.push(currentRequest);
      latestAgentNote = null;
      return;
    }

    const { content } = sessionRecord.message;
    if (typeof content === "string") return;
    content.forEach((contentBlock) => {
      if (contentBlock.type === "text" && contentBlock.text?.trim()) {
        latestAgentNote = readAgentNote(contentBlock.text);
        return;
      }
      if (contentBlock.type !== "tool_use" || !contentBlock.name) return;
      if (HELPER_AGENT_TOOL_NAMES.has(contentBlock.name) && contentBlock.id) {
        const taskDescription = contentBlock.input?.description;
        parsedSession.helperAgentLaunchByToolUseId.set(contentBlock.id, {
          request: currentRequest,
          task: typeof taskDescription === "string"
            ? shorten(taskDescription, MAXIMUM_HELPER_AGENT_TASK_CHARACTERS)
            : null,
        });
        return;
      }
      if (!AGENT_EDIT_TOOL_NAMES.has(contentBlock.name)) return;
      const filePath = readEditedFilePath(contentBlock);
      if (filePath === null) return;
      parsedSession.edits.push({
        filePath,
        timestamp: sessionRecord.timestamp,
        request: currentRequest,
        agentNote: latestAgentNote,
        helperAgentTask: helperAgentLaunch?.task ?? null,
      });
    });
  });

  return parsedSession;
}
