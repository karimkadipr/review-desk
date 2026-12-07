# Reviewdesk — Build Plan

A local app that helps a developer review large AI-generated changes. It reads the local Git working tree, then uses the developer's own Claude Code login (no API key) to:

1. **Triage**: score every changed file 1–10 for review priority, with reasons.
2. **Learn**: explain new technologies, APIs and patterns used in the changes.
3. **Decisions**: show the decisions the AI made, as a visual graph rather than text.

Build the features in that order. Each milestone must work end to end before the next starts.

---

## 1. Architecture decision

**Not a packaged desktop app, but it must run locally.** It needs the local Git repo and the local `claude` CLI, so it can't be a hosted website. It doesn't need Electron or Tauri either.

**Chosen setup: a local web app started from the terminal.**

```
cd my-repo
npx reviewdesk          # starts a local server on 127.0.0.1 and opens the browser
```

- A Node backend runs in the repo folder. It reads Git and calls the `claude` CLI.
- A React frontend runs in the browser at `http://127.0.0.1:<port>`.
- A desktop wrapper (Tauri) can come later without changing the code. Don't build it now.

**Using the Claude account instead of an API key.** The backend shells out to the installed Claude Code CLI in headless mode. The CLI uses whatever login the developer already has, including a Claude subscription. The app never handles keys or tokens.

```
claude -p "<prompt>" --output-format json
```

- Check the exact flags against `claude --help` on the installed version before relying on them.
- Run it with **no write or shell tools**: pass the diff inside the prompt, and allow read-only tools at most (`Read`, `Grep`, `Glob`).
- This is meant for personal and team use on our own machines. Before distributing it as a product, check Anthropic's terms for using Claude Code subscriptions in third-party tools.

---

## 2. Tech stack

| Layer | Choice |
|---|---|
| Language | TypeScript everywhere (strict mode) |
| Monorepo | pnpm workspaces: `apps/server`, `apps/web`, `packages/shared` |
| Backend | Node 20+, Fastify, `simple-git`, `zod` for validating AI output |
| Frontend | React + Vite, TanStack Query, Tailwind |
| Graph (feature 3) | React Flow (`@xyflow/react`) with `elkjs` for automatic layout |
| Diff view | `react-diff-view` or Monaco diff editor |
| Markdown (feature 2) | `react-markdown` with syntax highlighting |
| Tests | Vitest |

---

## 3. Repository layout

```
reviewdesk/
  apps/
    server/
      src/
        index.ts              # Fastify server, CLI entry, opens browser
        git/                  # status, diffs, hashing
        claude/runner.ts      # spawn `claude -p`, timeout, JSON parsing, retries
        claude/prompts/       # one file per feature prompt
        features/triage.ts
        features/learn.ts
        features/decisions.ts
        cache.ts              # .reviewdesk/cache/<hash>.json
        rules.ts              # loads .review-tiers.yml
    web/
      src/
        layout/               # left file list + right tabs
        tabs/Triage.tsx
        tabs/Learn.tsx
        tabs/Decisions.tsx
  packages/shared/            # zod schemas + TS types shared by server and web
  .review-tiers.yml.example
```

---

## 4. Layout (all milestones)

- **Left sidebar:** every changed file (staged, unstaged, untracked), with Git status letter (M/A/D/R) and +/− line counts. Clicking a file opens its diff in the main area. After triage runs, the list sorts by score and shows a colored score badge.
- **Top bar:** repo name, branch, number of changed files, and a **Refresh** button that re-reads Git.
- **Main area tabs:** `Triage` · `Learn` · `Decisions` · `Diff`.
- Every AI tab has a clear **Run** button. Nothing calls Claude automatically.
- While a run is going, show progress ("Analyzing batch 3 of 8"), and show partial results as each batch finishes.

---

## 5. Shared backend pieces (Milestone 0)

### 5.1 Git layer
- List changes: staged + unstaged + untracked (respect `.gitignore`).
- Per file: path, status, old path for renames, additions/deletions, binary flag, unified diff text.
- **Never read or send:** `.env*`, `*.pem`, `*.key`, anything matching a secrets denylist in config. Show these as "excluded" in the UI.
- Hash each file's diff (sha256) for caching.

### 5.2 Claude runner
- `runClaude(prompt, schema)`: spawn `claude -p` with `--output-format json`, timeout (default 120 s), capture stdout.
- Extract the model's text, then the JSON inside it. Validate it with the zod schema.
- If validation fails, retry once with a message saying the output was invalid and showing the validation error. After that, return a clear error to the UI.
- Run at most 3 calls in parallel.
- If `claude` is missing or not logged in, the UI shows how to fix it ("Install Claude Code and run `claude` once to log in").

### 5.3 Batching
- Large changes don't fit in one prompt. Group files into batches of about 40k characters of diff (configurable).
- Truncate any single diff over 15k characters, and tell the model it was truncated.

### 5.4 Cache
- Store results in `.reviewdesk/cache/` (and add that folder to the repo's `.gitignore`).
- Key: feature + diff hash + prompt version. Re-running with no changes returns instantly.

### 5.5 Rules file (optional, used by triage)
`.review-tiers.yml` in the repo root:
```yaml
always_high:        # score is never below 8
  - "src/auth/**"
  - "**/migrations/**"
  - "src/audit/**"
always_low:         # scored 1 without calling AI
  - "**/*.lock"
  - "pnpm-lock.yaml"
  - "src/generated/**"
  - "**/__snapshots__/**"
```
**Rules beat AI.** The AI can raise a score but can never lower it below a rule's floor.

**Milestone 0 is done when:** `npx reviewdesk` opens the app, the sidebar lists real changes, clicking a file shows its diff, and a test button proves `claude -p` returns parsed JSON.

---

## 6. Milestone 1 — Triage tab

**Goal:** on button press, every changed file gets a review-priority score (1–10), a one-line reason, and a short explanation of what changed.

**Flow**
1. Apply rules: `always_low` files get score 1 with no AI call. `always_high` files get a floor of 8.
2. Send the remaining files to Claude in batches.
3. Merge the results, apply rule floors, and sort by score (descending).

**Output schema (per file)**
```ts
{
  path: string,
  score: number,             // 1–10, integer
  category: "security" | "data" | "business-logic" | "api" | "ui" | "config" | "tests" | "generated" | "docs" | "other",
  reason: string,            // why this score, max 20 words
  summary: string,           // what changed, max 30 words
  watch_for: string[],       // 0–3 concrete things to check, each max 15 words
  confidence: "low" | "medium" | "high"
}
```

**Scoring guide (put this in the prompt verbatim)**
- **9–10:** auth, permissions, tenant isolation, data deletion, migrations, audit or log integrity, money, secrets, crypto.
- **7–8:** business logic, queries, API contracts, validation, error handling, concurrency.
- **4–6:** non-critical logic, integrations, tests for important code.
- **2–3:** UI behavior with no data impact, refactors, renames.
- **1:** styling, copy, formatting, generated files, lockfiles.
- If unsure, score higher, not lower. Low confidence means at least 5.

**Prompt (`prompts/triage.ts`)**
```
You are a senior code reviewer triaging a large AI-generated change.
For each file diff below, decide how important it is for a HUMAN to review it carefully.
Follow the scoring guide exactly. Judge by what the change can break, not by its size.
Return ONLY JSON matching this schema: { "files": [ <per-file object> ] }.
Include every file listed, in the same order. No prose outside the JSON.

<scoring guide>
<files>
--- FILE: path (status, +adds -dels) ---
<diff>
...
</files>
```

**UI**
- Score badges by color: red 8–10, amber 5–7, gray 1–4.
- Filter chips: All · Must read (8+) · Skim (5–7) · Skip (1–4).
- Each row shows path, score, category and reason. Expanding it shows the summary and "watch for" items. Clicking it opens the diff.
- A "Reviewed" checkbox per file, stored in `.reviewdesk/state.json`. If the file's diff hash changes, it goes back to unreviewed.
- A summary strip: "6 must read · 24 skim · 70 skip · 9/100 reviewed".

**Milestone 1 is done when:** on a branch with 50+ changed files, one click produces scores for every file, rule-matched files skip the AI, a second click with no changes returns from cache, and the reviewed state survives a restart.

---

## 7. Milestone 2 — Learn tab

**Goal:** on button press, a readable briefing on the technologies, APIs, language features and patterns used in the changes, focused on anything new or non-obvious.

**Flow**
1. Gather the diffs, plus the dependency manifest changes (`package.json`, lockfiles, `requirements.txt`, and so on) to detect new libraries.
2. Ask Claude for learning items, in batches, then send one final call that merges duplicates.
3. Optional: the user sets their skill level in settings (for example, "experienced in TypeScript and NestJS, newer to Postgres internals"). Include it in the prompt so basics get skipped.

**Output schema (per item)**
```ts
{
  id: string,
  title: string,                     // e.g. "Postgres partial indexes"
  kind: "library" | "language-feature" | "database" | "pattern" | "api" | "tooling" | "security",
  is_new_dependency: boolean,
  why_it_matters: string,            // max 40 words
  explanation_md: string,            // 80–200 words, markdown, plain language
  example_from_diff: { path: string, snippet: string },   // max 15 lines, copied from the diff
  pitfalls: string[],                // 0–3 items
  learn_more_query: string           // a search phrase, NOT a URL (avoids made-up links)
}
```

**Prompt rules (put these in `prompts/learn.ts`)**
- Only include things actually present in the diff. Quote the snippet exactly.
- Prefer what is new, unusual or easy to misuse. Skip common basics unless the user's level says otherwise.
- Never invent URLs or version numbers.
- At most 12 items, sorted by how much they matter for understanding this change.

**UI**
- Cards grouped by `kind`, with a "New dependency" badge where relevant.
- Each card shows the title and `why_it_matters`, and expands to the explanation, the code snippet (linking to the file), and the pitfalls.
- A "Mark as known" button hides that topic in future runs (stored in state).

**Milestone 2 is done when:** a change that adds a new library and uses an unfamiliar database feature produces cards for both, with correct snippets, and no made-up links.

---

## 8. Milestone 3 — Decisions tab (visual)

**Goal:** on button press, see the decisions the AI made while building this change, as an interactive graph you understand at a glance. Text appears only on click.

### 8.1 Where decisions come from (grounded, not invented)
Use these sources, in this order:
1. **Decision log written by the coding agent (best).** Add this instruction to the target repo's `CLAUDE.md`:
   > For every non-trivial choice (library, data model, API shape, security approach, tradeoff), append one JSON line to `.ai/decisions.jsonl`:
   > `{"id","title","question","chosen","alternatives":[...],"reason","files":[...],"risk":"low|medium|high","timestamp"}`
2. **Claude Code session transcripts.** Claude Code stores local session logs for each project. Confirm the location on the installed version; it is usually under `~/.claude/projects/`. Read the most recent sessions for this repo, and send only the assistant's reasoning and the user's messages, trimmed.
3. **The diff itself**, as a fallback. Any decision inferred only from the diff must be marked `source: "inferred"` and shown with a dashed outline.

### 8.2 Output schema
```ts
{
  decisions: [{
    id: string,
    title: string,                 // max 6 words: the node label
    question: string,              // "How should retention be enforced?"
    chosen: string,                // max 10 words
    alternatives: { option: string, why_rejected: string }[],   // 0–3
    reason: string,                // max 30 words
    files: string[],
    area: string,                  // e.g. "Data model", "Auth", "API", "UI"
    risk: "low" | "medium" | "high",
    source: "log" | "transcript" | "inferred",
    evidence: string               // short quote or file:line backing it
  }],
  edges: [{ from: string, to: string, type: "depends_on" | "led_to" | "conflicts_with" }]
}
```

### 8.3 Visual design
- **Main view: decision map.** React Flow, laid out left to right by `elkjs`. Decisions are grouped into **lanes by `area`**. Each node shows only the title and a risk color (red, amber, gray). The border shows the source: solid for logged, dotted for transcript, dashed for inferred. Edges show `led_to` and `depends_on`.
- **Click a node** to open a side panel with a small fork diagram: the **question** at the top, the **chosen** option highlighted, and the **rejected alternatives** grayed out with their one-line reasons. Below it: the files touched (click to open the diff) and the evidence.
- **Second view toggle: timeline.** Decisions in the order they were made (from timestamps), as a horizontal strip. This is useful for following how the build went.
- **Filter:** risk, area, source. Selecting a file in the left sidebar highlights the decisions that touched it.
- Never show long paragraphs on the canvas. If a label doesn't fit, shorten it in the prompt, not the CSS.

### 8.4 Prompt rules (`prompts/decisions.ts`)
- Extract only decisions supported by the provided sources, and quote evidence for each one.
- Merge duplicates. At most 25 decisions; prefer high-risk and architectural ones.
- Respect the word limits strictly, because they become node labels.
- Return only JSON matching the schema.

**Milestone 3 is done when:** with a `.ai/decisions.jsonl` present, the map shows those decisions correctly with no invented extras; without it, inferred decisions appear dashed; clicking any node shows its fork diagram and file links.

---

## 9. Non-functional requirements

- The server binds to `127.0.0.1` only.
- No telemetry. Nothing leaves the machine except through the `claude` CLI.
- All AI output is validated with zod before it reaches the UI. Invalid output gets a visible error, never a silent failure.
- Every prompt has a `PROMPT_VERSION` constant, which is part of the cache key.
- Handle these without crashing: an empty diff, binary files, renames, deleted files, a 500-file change, and a repo with no commits yet.
- Keep a `docs/decisions.md` for this project's own design decisions.

## 10. Later (do not build yet)

- Tauri desktop wrapper.
- VS Code extension that shows triage scores in the Source Control view.
- Running triage automatically on a pre-push hook.
- Measuring the AI's accuracy: compare its scores with what the human actually changed during review.
