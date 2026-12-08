import path from "node:path";
import { z } from "zod";

const MAXIMUM_SHOWN_PATTERN_CHARACTERS = 60;

// Only the assistant's tool calls in Claude Code's streamed output; every other line is skipped.
const assistantLineSchema = z.object({
  type: z.literal("assistant"),
  message: z.object({
    content: z.array(
      z
        .object({
          type: z.string(),
          name: z.string().optional(),
          input: z.record(z.string(), z.unknown()).optional(),
        })
        .passthrough(),
    ),
  }),
});

// One short line per file read, search or listing in a line of streamed output, for the progress shown while a run
// works. Paths are shown relative to the repository.
export function describeClaudeActivity(outputLine: string, workingDirectory: string): string[] {
  let lineJson: unknown;
  try {
    lineJson = JSON.parse(outputLine);
  } catch {
    return [];
  }
  const parsedLine = assistantLineSchema.safeParse(lineJson);
  if (!parsedLine.success) return [];
  return parsedLine.data.message.content.flatMap((contentBlock) => {
    if (contentBlock.type !== "tool_use" || contentBlock.name === undefined) return [];
    const toolInput = contentBlock.input ?? {};
    const readText = (fieldName: string) => (typeof toolInput[fieldName] === "string" ? toolInput[fieldName] : undefined);
    const showPath = (filePath: string) => {
      const relativePath = path.relative(workingDirectory, path.resolve(workingDirectory, filePath)).replaceAll("\\", "/");
      return relativePath === "" ? "the repository" : relativePath;
    };
    const showPattern = (pattern: string) =>
      pattern.length > MAXIMUM_SHOWN_PATTERN_CHARACTERS ? `${pattern.slice(0, MAXIMUM_SHOWN_PATTERN_CHARACTERS)}…` : pattern;

    const filePath = readText("file_path");
    const pattern = readText("pattern");
    const searchedPath = readText("path");
    const where = searchedPath ? ` in ${showPath(searchedPath)}` : "";
    if (contentBlock.name === "Read" && filePath) return [`Reading ${showPath(filePath)}`];
    if (contentBlock.name === "Grep" && pattern) return [`Searching for "${showPattern(pattern)}"${where}`];
    if (contentBlock.name === "Glob" && pattern) return [`Listing files matching ${showPattern(pattern)}${where}`];
    return [`Using ${contentBlock.name}`];
  });
}
