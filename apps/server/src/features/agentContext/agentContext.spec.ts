import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { encodeClaudeProjectFolderName } from "../decisions/readClaudeTranscripts";
import { createAgentContextReader } from "./createAgentContextReader";
import { findClaudeConfigDirectoryPaths } from "./findClaudeConfigDirectoryPaths";
import { parseSessionFile } from "./parseSessionFile";

function sessionLines(records: (object | string)[]) {
  return records.map((record) => (typeof record === "string" ? record : JSON.stringify(record))).join("\n");
}

function typed(timestamp: string, content: unknown, extra: object = {}) {
  return { type: "user", timestamp, message: { content }, ...extra };
}

function assistant(timestamp: string, content: object[]) {
  return { type: "assistant", timestamp, message: { content } };
}

function edit(filePath: string, toolName = "Edit") {
  return { type: "tool_use", id: `tool-${filePath}`, name: toolName, input: { file_path: filePath } };
}

describe("parseSessionFile", () => {
  it("ties each edit to the latest typed request and the agent's latest words, skipping plumbing", () => {
    const parsedSession = parseSessionFile(sessionLines([
      { type: "ai-title", aiTitle: "Dark mode" },
      typed("2026-12-07T10:00:00Z", "Convert the app to dark mode<ide_selection>noise</ide_selection>"),
      assistant("2026-12-07T10:00:01Z", [{ type: "text", text: "The top bar moves to gray-950 panels." }, edit("/repo/TopBar.tsx")]),
      typed("2026-12-07T10:00:02Z", [{ type: "tool_result", content: "ok" }]),
      typed("2026-12-07T10:00:03Z", "Summary of the earlier conversation", { isCompactSummary: true }),
      typed("2026-12-07T10:00:04Z", "<command-name>/compact</command-name>"),
      assistant("2026-12-07T10:00:05Z", [edit("/repo/App.tsx", "Write")]),
      typed("2026-12-07T10:00:06Z", [{ type: "text", text: "Now let me pick the repo" }]),
      assistant("2026-12-07T10:00:07Z", [{ type: "tool_use", id: "agent-1", name: "Agent", input: { description: "Build the picker" } }]),
      "not json",
    ]));

    expect(parsedSession.title).toBe("Dark mode");
    expect(parsedSession.requests.map((request) => request.text)).toEqual([
      "Convert the app to dark mode",
      "Now let me pick the repo",
    ]);
    expect(parsedSession.edits).toEqual([
      expect.objectContaining({ filePath: "/repo/TopBar.tsx", agentNote: "The top bar moves to gray-950 panels.", request: expect.objectContaining({ text: "Convert the app to dark mode" }) }),
      expect.objectContaining({ filePath: "/repo/App.tsx", agentNote: "The top bar moves to gray-950 panels.", request: expect.objectContaining({ text: "Convert the app to dark mode" }) }),
    ]);
    expect(parsedSession.helperAgentLaunchByToolUseId.get("agent-1")).toEqual({
      request: expect.objectContaining({ text: "Now let me pick the repo" }),
      task: "Build the picker",
    });
  });

  it("drops the agent's commentary about its own process, keeping words about the change", () => {
    const parsedSession = parseSessionFile(sessionLines([
      typed("2026-12-07T10:00:00Z", "Add retries"),
      assistant("2026-12-07T10:00:01Z", [{ type: "text", text: "Wrapping the charge call in three retries with backoff." }, edit("/repo/a.ts")]),
      assistant("2026-12-07T10:00:02Z", [{ type: "text", text: "That replacement didn't apply. I'll make it with the Edit tool:" }, edit("/repo/b.ts")]),
      assistant("2026-12-07T10:00:03Z", [{ type: "text", text: "Let me check the tests now." }, edit("/repo/c.ts")]),
      assistant("2026-12-07T10:00:04Z", [{ type: "text", text: "Done." }, edit("/repo/d.ts")]),
    ]));
    expect(parsedSession.edits.map((sessionEdit) => sessionEdit.agentNote)).toEqual([
      "Wrapping the charge call in three retries with backoff.",
      null,
      null,
      null,
    ]);
  });

  it("gives a helper agent's edits the developer's request, never the helper's own prompt", () => {
    const parsedSession = parseSessionFile(
      sessionLines([
        typed("2026-12-07T10:00:00Z", "You are working in the monorepo. Build the picker dialog."),
        assistant("2026-12-07T10:00:01Z", [edit("/repo/Picker.tsx")]),
      ]),
      { request: { text: "Let me pick the repo", timestamp: "2026-12-07T09:59:00Z" }, task: "Build the picker" },
    );
    expect(parsedSession.requests).toEqual([]);
    expect(parsedSession.edits).toEqual([
      expect.objectContaining({ request: expect.objectContaining({ text: "Let me pick the repo" }), helperAgentTask: "Build the picker" }),
    ]);
  });
});

describe("findClaudeConfigDirectoryPaths", () => {
  it("finds CLAUDE_CONFIG_DIR and every ~/.claude* folder once", async () => {
    const homePath = await mkdtemp(path.join(tmpdir(), "reviewdesk-home-"));
    try {
      await Promise.all([".claude", ".claude-work", ".claudette", "other"].map((folderName) => mkdir(path.join(homePath, folderName))));
      const configPaths = await findClaudeConfigDirectoryPaths({ CLAUDE_CONFIG_DIR: path.join(homePath, ".claude-work") }, homePath);
      expect(configPaths.map((configPath) => path.basename(configPath)).sort()).toEqual([".claude", ".claude-work"]);
    } finally {
      await rm(homePath, { recursive: true, force: true });
    }
  });
});

describe("createAgentContextReader", () => {
  let workPath: string;
  let repositoryRootPath: string;
  let projectsPath: string;

  beforeEach(async () => {
    workPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-agent-context-"));
    repositoryRootPath = path.join(workPath, "my-repo");
    projectsPath = path.join(workPath, "config", "projects");
    await mkdir(repositoryRootPath, { recursive: true });
  });

  afterEach(async () => {
    await rm(workPath, { recursive: true, force: true });
  });

  async function writeSession(projectPath: string, sessionId: string, records: object[]) {
    const projectFolderPath = path.join(projectsPath, encodeClaudeProjectFolderName(projectPath));
    await mkdir(projectFolderPath, { recursive: true });
    const sessionFilePath = path.join(projectFolderPath, `${sessionId}.jsonl`);
    await writeFile(sessionFilePath, sessionLines(records));
    return sessionFilePath;
  }

  function readContext(changedFilePaths: string[], since: Date | null = null) {
    const readAgentContext = createAgentContextReader(async () => [path.join(workPath, "config")]);
    return readAgentContext({ repositoryRootPath, branchName: null, changedFilePaths, since });
  }

  it("groups edits by changed file, across the repository's and its subfolders' sessions, and helper agents", async () => {
    const parentSessionPath = await writeSession(repositoryRootPath, "main", [
      { type: "ai-title", aiTitle: "Picker work" },
      typed("2026-12-07T10:00:00Z", "Let me choose the repo"),
      assistant("2026-12-07T10:00:01Z", [
        { type: "text", text: "Adding a POST route that switches the repository." },
        edit(path.join(repositoryRootPath, "src", "routes.ts")),
        edit(path.join(workPath, "elsewhere", "outside.ts")),
        edit(path.join(repositoryRootPath, "unchanged.ts")),
        { type: "tool_use", id: "agent-1", name: "Agent", input: { description: "Build the dialog" } },
      ]),
    ]);
    const helperFolderPath = path.join(parentSessionPath.replace(/\.jsonl$/, ""), "subagents");
    await mkdir(helperFolderPath, { recursive: true });
    await writeFile(path.join(helperFolderPath, "agent-x.meta.json"), JSON.stringify({ toolUseId: "agent-1" }));
    await writeFile(path.join(helperFolderPath, "agent-x.jsonl"), sessionLines([
      typed("2026-12-07T10:01:00Z", "Helper prompt"),
      assistant("2026-12-07T10:01:01Z", [edit(path.join(repositoryRootPath, "src", "Dialog.tsx"))]),
    ]));
    await writeSession(path.join(repositoryRootPath, "src"), "sub", [
      typed("2026-12-07T11:00:00Z", "Fix the route"),
      assistant("2026-12-07T11:00:01Z", [edit(path.join(repositoryRootPath, "src", "routes.ts"))]),
    ]);
    // A sibling repository whose name starts the same way: its folder is read, but its paths are outside this one.
    await writeSession(`${repositoryRootPath}-other`, "other", [
      typed("2026-12-07T10:00:00Z", "Other repo work"),
      assistant("2026-12-07T10:00:01Z", [edit(path.join(`${repositoryRootPath}-other`, "src", "routes.ts"))]),
    ]);

    const agentContext = await readContext(["src/routes.ts", "src/Dialog.tsx", "src/by-shell.ts"]);
    expect(agentContext.files.find((file) => file.path === "src/routes.ts")).toEqual({
      path: "src/routes.ts",
      requests: [
        { text: "Let me choose the repo", timestamp: "2026-12-07T10:00:00Z", sessionTitle: "Picker work" },
        { text: "Fix the route", timestamp: "2026-12-07T11:00:00Z", sessionTitle: null },
      ],
      agentNotes: ["Adding a POST route that switches the repository."],
      helperAgentTasks: [],
      editCount: 2,
      lastEditedAt: "2026-12-07T11:00:01Z",
    });
    expect(agentContext.files.find((file) => file.path === "src/Dialog.tsx")).toMatchObject({
      requests: [{ text: "Let me choose the repo" }],
      helperAgentTasks: ["Build the dialog"],
    });
    expect(agentContext.files.map((file) => file.path).sort()).toEqual(["src/Dialog.tsx", "src/routes.ts"]);
    expect(agentContext.taskRequests.map((request) => request.text)).toContain("Fix the route");
  });

  it("leaves out edits from before the last commit, keeping the session's last requests before it as the task", async () => {
    const sessionFilePath = await writeSession(repositoryRootPath, "old", [
      typed("2026-12-01T10:00:00Z", "Old work"),
      assistant("2026-12-01T10:00:01Z", [edit(path.join(repositoryRootPath, "a.ts"))]),
      typed("2026-12-07T10:00:00Z", "New work"),
      assistant("2026-12-07T10:00:01Z", [edit(path.join(repositoryRootPath, "b.ts"))]),
    ]);
    const agentContext = await readContext(["a.ts", "b.ts"], new Date("2026-12-05T00:00:00Z"));
    expect(agentContext.files.map((file) => file.path)).toEqual(["b.ts"]);
    expect(agentContext.taskRequests.map((request) => request.text)).toEqual(["Old work", "New work"]);

    await utimes(sessionFilePath, new Date("2026-12-01"), new Date("2026-12-01"));
    expect(await readContext(["a.ts", "b.ts"], new Date("2026-12-05T00:00:00Z"))).toEqual({
      sessionCount: 0,
      taskRequests: [],
      files: [],
    });
  });

  it("says nothing when there is no session history", async () => {
    expect(await readContext(["a.ts"])).toEqual({ sessionCount: 0, taskRequests: [], files: [] });
  });
});
