// Stands in for the `claude` CLI in tests: `node fakeClaude.mjs <scenario> ...claudeArguments`, prompt on stdin.
const [scenario, ...claudeArguments] = process.argv.slice(2);

const stdinChunks = [];
for await (const stdinChunk of process.stdin) stdinChunks.push(stdinChunk);
const prompt = Buffer.concat(stdinChunks).toString("utf8");

// Asked for streamed output, the answer comes after a few messages, as the real CLI's would: one reading a file,
// one searching, one listing files.
function printStreamedMessages() {
  if (!claudeArguments.includes("stream-json")) return;
  const toolUses = [
    { name: "Read", input: { file_path: `${process.cwd()}/src/index.ts` } },
    { name: "Grep", input: { pattern: "export const", path: "src" } },
    { name: "Glob", input: { pattern: "**/*.test.ts" } },
  ];
  process.stdout.write(`${JSON.stringify({ type: "system", subtype: "init" })}\n`);
  toolUses.forEach((toolUse) =>
    process.stdout.write(
      `${JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id: "tool", ...toolUse }] } })}\n`,
    ),
  );
}

function printEnvelope(envelopeFields) {
  printStreamedMessages();
  process.stdout.write(
    JSON.stringify({ type: "result", subtype: "success", is_error: false, total_cost_usd: 0.01, ...envelopeFields }),
  );
}

// Triage answers: score 3 for paths containing "auth" (to test rule floors), 6 for the rest.
function readPromptFilePaths() {
  return [...prompt.matchAll(/^--- FILE: (.+?) \(/gm)].map((fileHeaderMatch) => fileHeaderMatch[1]);
}

// With a <task> section: "matches" for files that came with <author-intent>, "unclear" for the rest.
function readIntentFields(filePath) {
  if (!prompt.includes("<task>")) return {};
  const fileSection = prompt.split(`--- FILE: ${filePath} (`)[1]?.split("--- FILE: ")[0] ?? "";
  const hasAuthorIntent = fileSection.includes("<author-intent>");
  return {
    intentMatch: hasAuthorIntent ? "matches" : "unclear",
    intentNote: hasAuthorIntent ? fileSection.match(/^Asked: (.*)$/m)?.[1] ?? "" : "No recorded edit",
  };
}

function printTriageAnswer(filePaths) {
  const files = filePaths.map((filePath) => ({
    path: filePath,
    score: filePath.includes("auth") ? 3 : 6,
    category: "business-logic",
    reason: `Fake reason for ${filePath}`,
    summary: "Fake summary",
    watchFor: [],
    confidence: "high",
    ...readIntentFields(filePath),
  }));
  printEnvelope({ result: "", structured_output: { files }, total_cost_usd: 0.02 });
}

// Learn answers. A batch gets one item per file in <files>, quoting the file's first added line, plus one
// "Zod schemas" item in every batch so the merge has a repeat to remove.
function readPromptSection(sectionName) {
  const sectionMatch = prompt.match(new RegExp(`<${sectionName}>\\n([\\s\\S]*?)</${sectionName}>`));
  return sectionMatch ? sectionMatch[1] : "";
}

function readSectionFiles(sectionText) {
  return [...sectionText.matchAll(/^--- FILE: (.+?) \(.*\n((?:(?!--- FILE: ).*\n)*)/gm)].map((fileMatch) => ({
    path: fileMatch[1],
    firstAddedLine:
      fileMatch[2]
        .split("\n")
        .find((diffLine) => diffLine.startsWith("+") && !diffLine.startsWith("+++"))
        ?.slice(1) ?? "",
  }));
}

function createLearnItem(title, kind, file, isNewDependency = false) {
  return {
    title,
    kind,
    isNewDependency,
    whyItMatters: `Fake reason for ${title}`,
    explanationMd: `**${title}** explained.`,
    exampleFromDiff: { path: file.path, snippet: file.firstAddedLine },
    pitfalls: [],
    learnMoreQuery: `${title} guide`,
  };
}

function printLearnBatchAnswer({ isSnippetInvented = false } = {}) {
  const files = readSectionFiles(readPromptSection("files"));
  const manifestFiles = readSectionFiles(readPromptSection("dependency-manifests"));
  const items = files.map((file) =>
    createLearnItem(`Topic in ${file.path}`, "pattern", isSnippetInvented ? { ...file, firstAddedLine: "invented();" } : file),
  );
  const zodFile = [...manifestFiles, ...files][0];
  if (zodFile) items.push(createLearnItem("Zod schemas", "library", zodFile, prompt.includes('"zod"')));
  printEnvelope({ result: "", structured_output: { items }, total_cost_usd: 0.03 });
}

function printLearnMergeAnswer() {
  const knownTitles = readPromptSection("known-topics")
    .split("\n")
    .map((knownLine) => knownLine.replace(/^- /, "").replace(/ \(.*\)$/, "").toLowerCase());
  const seenTitles = new Set();
  const items = JSON.parse(readPromptSection("items")).filter((item) => {
    const title = item.title.toLowerCase();
    if (seenTitles.has(title) || knownTitles.includes(title)) return false;
    seenTitles.add(title);
    return true;
  });
  printEnvelope({ result: "", structured_output: { items }, total_cost_usd: 0.01 });
}

// Decisions answer: every log line as a "log" decision, one "transcript" decision per transcript message containing
// "decided" (quoting it), one "inferred" decision per diff file when inferring is allowed, plus one made-up "log"
// decision the server must drop. Each inferred decision says it produced the file's first added line.
function printDecisionsAnswer() {
  const createDecision = (id, source, evidence, files = []) => ({
    id,
    title: `Decision ${id}`,
    situation: `Situation for ${id}.`,
    chosen: `Choice ${id}`,
    alternatives: [{ option: "Other option", whyRejected: "Fake reason" }],
    reason: `Fake reason for ${id}`,
    produced: source === "inferred" ? [{ kind: "function", name: `Code for ${id}`, path: files[0], snippet: evidence }] : [],
    files,
    area: source === "inferred" ? "Code" : "Data model",
    risk: "low",
    source,
    evidence,
  });
  const logDecisions = readPromptSection("decision-log")
    .split("\n")
    .filter((logLine) => logLine.startsWith("{"))
    .map((logLine) => JSON.parse(logLine))
    .map((logEntry) => createDecision(logEntry.id, "log", logEntry.reason));
  const transcriptDecisions = [...readPromptSection("session-transcript").matchAll(/^\[[^\]]+\] \w+: (.*decided.*)$/gm)].map(
    (messageMatch, messageIndex) => createDecision(`transcript-${messageIndex + 1}`, "transcript", messageMatch[1]),
  );
  const isInferring = !prompt.includes("do NOT add decisions from the code");
  const inferredDecisions = isInferring
    ? readSectionFiles(readPromptSection("diff")).map((file, fileIndex) =>
        createDecision(`inferred-${fileIndex + 1}`, "inferred", file.firstAddedLine, [file.path]),
      )
    : [];
  const decisions = [
    ...logDecisions,
    ...transcriptDecisions,
    ...inferredDecisions,
    createDecision("invented-log-id", "log", "Nothing backs this"),
  ];
  printEnvelope({ result: "", structured_output: { decisions }, total_cost_usd: 0.05 });
}

// Overview and Data flow: one part and one flow step per diff file, quoting its first added line, plus a step in a
// file the branch never touched, which Claude wrongly calls "new" so the server must correct it to "unchanged".
function printBigPictureAnswer() {
  const files = readSectionFiles(readPromptSection("diff"));
  const requests = readPromptSection("developer-requests").trim();
  const overview = {
    requirement: `Requested: ${requests}`,
    summary: "Fake summary of the feature.",
    parts: files.map((file) => ({ name: `Part ${file.path}`, kind: "service", description: "Fake part", paths: [file.path], status: "changed" })),
    reviewFocus: ["Fake focus"],
  };
  const steps = [
    ...files.map((file) => ({ layer: "server", title: `Step in ${file.path}`, detail: "Fake detail", code: file.firstAddedLine, path: file.path, status: "changed" })),
    { layer: "database", title: "Existing database client", detail: "Fake", code: "invented();", path: "src/untouched.ts", status: "new" },
  ];
  const flows = [{ id: "save", name: "Saving a thing", direction: "write", trigger: "The user saves", summary: "Fake flow", steps }];
  printEnvelope({ result: "", structured_output: { overview, flows }, total_cost_usd: 0.4 });
}

// A flow in depth: each step's symbol is its file's name ("save" for src/save.ts), with one call whose code is real
// in the first step's file and invented elsewhere. It answers one step short, so the server must pad the last one.
function printFlowDetailsAnswer() {
  const stepFilePaths = [...prompt.matchAll(/^File: (.+)$/gm)].map((fileMatch) => fileMatch[1]);
  const steps = stepFilePaths.slice(0, -1).map((filePath, stepIndex) => ({
    symbol: filePath.split("/").pop().replace(/\.\w+$/, ""),
    inputs: [{ name: "id", type: "string", description: "Fake input" }],
    calls: [
      {
        kind: "function",
        name: "fakeCall",
        description: "Fake call",
        code: stepIndex === 0 ? `export function ${filePath.split("/").pop().replace(/\.\w+$/, "")}() {}` : "invented();",
      },
    ],
    output: { name: "result", type: "Thing", description: "Fake output" },
    sideEffects: [],
    errors: ["Throws when missing"],
    handsOver: "result",
  }));
  printEnvelope({ result: "", structured_output: { steps }, total_cost_usd: 0.3 });
}

// Batches: the first batch has every file but the last, plus a path that isn't changed and a repeat; the second
// shares the first file. The last file is left out, so the server must list it as not in a batch. The summary echoes
// the import line the prompt gave for the first file.
function printReviewBatchesAnswer() {
  const filePaths = readPromptFilePaths();
  const importLine = prompt.match(/^Imports changed files: (.*)$/m)?.[1] ?? "none";
  const sections = [
    {
      title: "Teams",
      batches: [
        {
          title: "Create a team role",
          summary: `Imports: ${importLine}`,
          requestIds: ["R1", "R99"],
          files: [
            ...filePaths.slice(0, -1).map((filePath) => ({ path: filePath, role: `Part of ${filePath}` })),
            { path: "src/not-changed.ts", role: "Invented" },
            { path: filePaths[0], role: "Repeated" },
          ],
        },
        { title: "Delete a team role", summary: "Removes a role", requestIds: [], files: [{ path: filePaths[0], role: "Shared" }] },
        { title: "Empty", summary: "Nothing real", requestIds: [], files: [{ path: "src/invented.ts", role: "Invented" }] },
      ],
    },
  ];
  printEnvelope({ result: "", structured_output: { sections }, total_cost_usd: 0.25 });
}

const isLearnMergePrompt = prompt.includes("<known-topics>");

const scenarios = {
  decisions: () => printDecisionsAnswer(),
  "big-picture": () => (prompt.includes("<flow>") ? printFlowDetailsAnswer() : printBigPictureAnswer()),
  learn: () => (isLearnMergePrompt ? printLearnMergeAnswer() : printLearnBatchAnswer()),
  "learn-merge-failing": () =>
    isLearnMergePrompt ? printEnvelope({ result: "No JSON for the merge." }) : printLearnBatchAnswer(),
  "learn-inventing-snippets": () => printLearnBatchAnswer({ isSnippetInvented: true }),
  "review-batches": () => printReviewBatchesAnswer(),
  triage: () => printTriageAnswer(readPromptFilePaths()),
  "triage-skipping-last-file": () => printTriageAnswer(readPromptFilePaths().slice(0, -1)),
  "triage-failing-on-broken-file": () =>
    readPromptFilePaths().includes("src/broken.ts")
      ? printEnvelope({ result: "No JSON for this batch." })
      : printTriageAnswer(readPromptFilePaths()),
  "structured-output": () => printEnvelope({ result: "", structured_output: { greeting: "Hello" } }),
  "fenced-text": () => printEnvelope({ result: 'Sure:\n```json\n{"greeting": "Hello from a fence"}\n```' }),
  "invalid-then-valid": () =>
    prompt.includes("Your previous answer was invalid")
      ? printEnvelope({ result: '{"greeting": "Fixed on retry"}' })
      : printEnvelope({ result: '{"salutation": "wrong field"}' }),
  "always-invalid": () => printEnvelope({ result: "I would rather not answer in JSON." }),
  "not-logged-in": () => printEnvelope({ is_error: true, subtype: "error", result: "Not logged in · Please run /login" }),
  "not-json": () => process.stdout.write("Welcome to Claude Code!"),
  "echo-invocation": () =>
    printEnvelope({ result: "", structured_output: { greeting: JSON.stringify({ prompt, claudeArguments }) } }),
  hang: () => setTimeout(() => undefined, 60_000),
  // `claude auth status --json`, signed in with a Claude subscription, then signed out (which exits 1).
  "account-signed-in": () =>
    process.stdout.write(
      JSON.stringify({
        loggedIn: true,
        authMethod: "claude.ai",
        email: "dev@example.com",
        orgName: "Example Org",
        subscriptionType: "max",
        planTier: "default_claude_max_20x",
        configDirectory: "/home/dev/.claude",
        claudeArguments,
      }),
    ),
  "account-signed-out": () => {
    process.stdout.write(JSON.stringify({ loggedIn: false, authMethod: "none", configDirectory: "" }));
    process.exitCode = 1;
  },
};

const runScenario = scenarios[scenario];
if (!runScenario) {
  process.stderr.write(`Unknown fake claude scenario: ${scenario}`);
  process.exit(2);
}
runScenario();
