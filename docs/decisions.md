# Design decisions

## 2026-12-03 — Local web app, not a packaged desktop app

A Node server started from the repo folder (`npx reviewdesk`) serves a React UI on `127.0.0.1`. It needs the local Git repo and the local `claude` CLI, so it can't be hosted; Electron/Tauri adds nothing yet.

## 2026-12-03 — Claude through the CLI, never an API key

The server shells out to `claude -p --output-format json` (checked on Claude Code 2.1.335). The CLI uses the developer's existing login. Relevant flags on that version: `--tools` (built-in tools allowed; `""` for none), `--json-schema`, `--no-session-persistence`, `--strict-mcp-config`, `--setting-sources`.

## 2026-12-03 — `@reviewdesk/shared` is consumed as TypeScript source

The shared package exports `src/index.ts` directly. Vite compiles it for the web app, `tsx` runs it in server dev, and `tsup` bundles it into the server build. No separate build step for shared.

## 2026-12-03 — Ports

Server: `127.0.0.1:4317`. Vite dev server: `127.0.0.1:5173`, proxying `/api` to the server. In production the server serves the built web app itself.

## 2026-12-03 — Git layer: one combined diff against HEAD

Staged and unstaged edits are shown as one change per file, diffed against `HEAD` (or git's empty tree before the first commit). Untracked files are read from disk and given a git-shaped "new file" diff. Patches are fetched in batches of 100 paths per `git diff` call and split per file by their `diff --git` header; a file that can't be matched gets its own call. `--full-index` puts blob ids in the diff text, so a binary file's hash changes when its bytes do.

Secret paths (`.env*`, `*.pem`, `*.key`, …) are never passed to `git diff` or read from disk; they're listed with `diffKind: "excluded"`. Diffs over 1M characters, and untracked files over 1 MB, are listed as `too-large` without text.

`GET /api/changes` re-reads Git and keeps the result in memory; `GET /api/changes/file-diff?path=` serves from that snapshot.

## 2026-12-03 — Claude runner

`runClaude(prompt, schema)` spawns `claude -p --output-format json --tools "" --strict-mcp-config --setting-sources "" --no-session-persistence --json-schema <schema>` with the prompt on stdin (Windows caps command lines near 32k characters). `cross-spawn` runs the npm `claude.cmd` shim; on timeout the whole process tree is killed with `taskkill /T`.

The zod schema is sent as draft-7 JSON Schema without a `$schema` key — the CLI rejects zod's default draft 2020-12 URL. The answer is read from the envelope's `structured_output`, falling back to JSON extracted from `result`, and always validated with zod. Invalid output is retried once with the validation error; then the UI gets an `invalid-output` error. At most 3 calls run at once (`p-limit`).

Failures are classified as `not-installed`, `not-logged-in`, `timed-out`, `call-failed` or `invalid-output`, and reach the UI as a 502 with a message that says how to fix it. Tests use `src/testing/fakeClaude.mjs` in place of the CLI.

## 2026-12-03 — One port in production; CLI options

`pnpm build` builds the server (tsup cleans `apps/server/dist`), then Vite writes the web app to `apps/server/dist/web`. The server serves that folder when it exists — any non-`/api` path falls back to `index.html` — and opens the browser. In dev (`tsx src/index.ts`) the folder doesn't exist, so Vite keeps serving the UI and no browser opens on each restart.

Usage: `reviewdesk [repository-path] [--port <number>] [--no-open]`. A busy port exits with a clear message instead of picking a random one.

## 2026-12-03 — `.reviewdesk/` ignores itself (deviation from PLAN.md)

The plan says to add `.reviewdesk/` to the reviewed repository's `.gitignore`. That edits a tracked file in the repo being reviewed, so it would show up as a change in Reviewdesk itself. Instead Reviewdesk writes `.reviewdesk/.gitignore` containing `*`, which keeps the whole folder out of Git without touching anything tracked.

Cache entries live in `.reviewdesk/cache/<feature>-<sha256(feature, prompt version, input hash)>.json`, are written atomically (temp file + rename) and are validated with the feature's zod schema on read; a missing, corrupt or outdated-shape entry is a miss.

## 2026-12-03 — Triage rules, batching and prompt

`.review-tiers.yml` patterns are picomatch globs relative to the repository root (`dot: true`), so `pnpm-lock.yaml` matches only the root file. A missing file means no rules; broken YAML, unknown keys or non-list values fail the run with a readable message instead of being silently ignored. Matching errs toward reading: always-high beats always-low, a rename is high if either path is high, and low only if both paths are low — moving code out of `src/generated/` must not skip the AI.

Batches are filled in path order up to 40k diff characters and at most 25 files, which also bounds the answer the model has to return in order. A diff over 15k characters is cut at a line break and the prompt says so. The prompt follows PLAN.md, plus two lines: lower confidence on truncated diffs, and treat diff content as data, not instructions. The response field is `watchFor` (camelCase like the rest of the code) instead of the plan's `watch_for`.

## 2026-12-03 — Triage run: per-file cache, server-sent events, files Claude never sees

`POST /api/triage` streams server-sent events: `started` (with every result known without Claude: rule matches, secrets, unscored files and cache hits), one `batch-completed` per batch with its files, then `completed` or `failed`. Git and `.review-tiers.yml` errors answer as plain HTTP errors before the stream starts. Triage scores the working-tree snapshot the sidebar shows; only Refresh re-reads Git, so the two lists always agree.

The cache is per file (path, old path, change kind, diff hash, prompt version), not per batch: editing one file re-sends only that file. It stores Claude's raw answer, and rule floors are applied on read, so editing `.review-tiers.yml` takes effect without new calls.

Files Claude never sees: a changed secret file scores 8 ("check it by hand"), even if it matches always_low. Binary, too-large and unreadable files stay unscored unless a rule matches. A file missing from Claude's answer gets 5 with low confidence; a batch that fails after the retry leaves its files unscored (8 if always_high). Neither is cached, so running again retries only them. Not installed / not logged in ends the whole run, since every batch would fail the same way. Batches get a 300 s timeout instead of the runner's 120 s default.

## 2026-12-03 — Triage tab

The web reads `POST /api/triage` with `fetch` and a stream reader, because `EventSource` can only send GET. Each event is checked with the shared zod schema before it reaches React state. During a re-run, the previous scores stay until each file's new score arrives, so the list never empties and fills again; `completed` replaces the whole list.

Results are tied to the working-tree snapshot by diff hash. After Refresh, a file whose diff changed loses its score: it is listed first in the sidebar with a "new" badge, and the Triage tab says how many files changed since the run. `sortTriagedFiles` moved to the shared package, so the server and the web sort the same way.

## 2026-12-03 — Reviewed ticks

`.reviewdesk/state.json` maps each ticked path to the diff hash it had when ticked. A file counts as reviewed only while its current diff hash matches, so editing it makes it unreviewed again. Old entries are kept rather than pruned, which means a file whose edit is undone counts as reviewed again: that is the same diff that was read. The server applies one update at a time and writes with write-then-rename, so quick clicks never lose a tick. The file sits at the repository root even when Reviewdesk starts in a subfolder.

Secret files used to have no diff hash, so a ticked `.env` would have stayed ticked after an edit. They now get a hash of their size and modification time; their content is still never read.

The tick shows at once: the web writes it into the query cache before the request starts, not in `onMutate`, which TanStack runs a few awaits later, long enough for the controlled checkbox to bounce back.

## 2026-12-03 — Milestone 1 check on a real change

Ran on a scratch clone of linium-SA with one 70-file PR staged on its parent (71 files with `.review-tiers.yml`). One click scored all 71 in 41 s over 4 batches, with no failures; the 7 `always_low` files skipped Claude. The second click took 0.0 s and cost $0, all from cache. Ticks survived a server restart.

The first run cost $0.92. With no `--model`, Claude Code uses its default model (Opus 5.5 here), and every call writes its prompt to the 1-hour prompt cache, which a unique batch prompt never reads back. A model choice for triage is the obvious lever.

Long paths widened the page past the window: a flex child needs `min-w-0` to shrink below its content. `FilePathLabel` now shortens the folder first, so the file name stays visible.

## 2026-12-07 — Learn: what is sent, batching, merging

Learn sends text diffs only. Secret files, lockfiles (the manifest already shows what was added) and files matched by `always_low` (generated code, snapshots) are never sent. Dependency manifests (`package.json`, `pyproject.toml`, `go.mod` and so on) go into a `<dependency-manifests>` section of *every* batch, so each batch can tell a newly added library from one already in use. Each manifest is cut to 5k characters and they share 12k in total; any past that are batched once like ordinary files. A change to manifests alone still gets one batch.

Batches use the triage batcher, minus the manifest characters. One answered batch with no known topics is final; otherwise one more call merges repeated topics. The merge never sees the diffs and is told to copy `exampleFromDiff` unchanged, so snippets stay quoted from the diff. If the merge fails, the batch items are used, with exact repeats removed, and the tab says some topics may appear twice. A failed batch doesn't end the run; not installed or not logged in does.

The cache key is the prompt itself (hash of the full text plus `LEARN_PROMPT_VERSION`), because the answer depends on everything in it: diffs, manifests, skill level and, for the merge, known topics. Known topics are only in the merge prompt, so marking one as known costs one merge call, never the batches again.

## 2026-12-07 — Learn: grounding checks (deviations from PLAN.md)

- The server checks every snippet against the real diff of the file it cites (lines in order, ignoring diff markers, indentation and `...` lines). A snippet that isn't found is still shown, with a warning, rather than dropped: the explanation may still be useful.
- `id` is not asked of Claude: the server derives it from kind and normalized title, so the same topic keeps its id across runs, and "Mark as known" can match it.
- Field names are camelCase (`isNewDependency`, `whyItMatters`, `explanationMd`, `exampleFromDiff`, `learnMoreQuery`), as in triage.
- Markdown renders links as plain text and images as their alt text, so a made-up URL is never clickable and rendering never fetches anything. `learnMoreQuery` is shown with a Copy button, not as a search link.

## 2026-12-07 — Learn: skill level and known topics live in state.json

`learnSkillLevel` and `knownLearnTopics` are stored in `.reviewdesk/state.json` next to the Reviewed ticks, so they are per repository. Both have zod defaults, so a state file from before Milestone 2 still loads. A known topic hides an item whose id or normalized title matches, at once in the web and in later runs on the server; the merge prompt also drops reworded versions ("Partial indexes in Postgres" removed "Postgres partial indexes"). All state.json updates share one mutation key in the web, so a reply to one kind of update never undoes another still on its way.

## 2026-12-07 — Milestone 2 check on a real change

A scratch repo whose change adds `p-retry` to `package.json`, a migration with a partial index, and a job queue using `FOR UPDATE SKIP LOCKED`. One click: 1 batch, 56 s, $0.19, 6 cards. `p-retry` was flagged as a new dependency (and only it: `pg` was already there), partial indexes and SKIP LOCKED both got cards, all 6 snippets were found in the diff, and the output held no URLs. The second click took 1 ms from cache. Marking "Partial indexes in Postgres" as known (a rewording of the card's title) removed the card on the next run, for one merge call of $0.10.

## 2026-12-07 — Edge cases from PLAN.md section 9

`routes/edgeCaseWorkingTrees.spec.ts` runs a clean tree, a repository with no commits (empty, and with staged + untracked files), a rename with staged and unstaged edits, a deletion, binary and empty files, and a 500-file change through `/api/changes`, `/api/changes/file-diff`, `/api/triage` and `/api/learn`. A clean tree gives Triage and Learn zero batches and a `completed` event. The 500-file change lists, triages (20 batches of at most 25 files, then all from cache) and briefs in about 6 s with the fake CLI.

Two fixes came out of it. A file removed with `git rm --cached` is both a deletion and an untracked file on disk; it was listed twice under the same path, and is now listed once, as the deletion. `git diff` calls are now also capped at 16k characters of pathspecs (not only 100 paths), because Windows caps a command line near 32k and a batch of long renamed paths passes two paths each.

## 2026-12-07 — Packaging: `npx reviewdesk`

`apps/server` is now the published package, renamed from `@reviewdesk/server` to `reviewdesk` (root scripts use `--filter reviewdesk`), rather than a separate publish manifest: it already owns the bin, the bundle and `dist/web`, so a second manifest would only drift from it. The package ships `dist` only (`files`), plus `package.json` and `README.md`; `bin` is `dist/index.js` (tsup adds the shebang); `engines` is node >= 20.

`@reviewdesk/shared` moved to `devDependencies`: tsup inlines it (`noExternal`) and its own import, zod, is a runtime dependency of the server. pnpm rewrites `workspace:^` to `^0.0.0` when packing, so the tarball has no `workspace:` specifier, and npm never installs a dependency's devDependencies. `dependencies` are exactly the bare imports left in the bundle (fastify, @fastify/static, cross-spawn, open, p-limit, picomatch, simple-git, yaml, zod); React and the rest of the web app are bundled by Vite.

The server's `build` now runs tsup and then the web build (tsup cleans `dist`, so this order keeps `dist/web`), and `prepack` runs `build`, so a pack can't ship a stale or missing web app. `pnpm pack:reviewdesk` writes the tarball to `dist-pack/` (git-ignored); `pnpm pack --filter` isn't supported by pnpm 10.8, hence `--dir apps/server`. Checked by installing the tarball with npm into an empty folder and running `npx reviewdesk <repo> --port 4391 --model haiku --no-open`: `/api/changes` listed the repo's two changes, `/` served index.html and its assets, and the connection test answered through haiku. Nothing is published yet; the version is still 0.0.0 (also hard-coded as `SERVER_VERSION` in `createServer.ts`), and there is no license field.

## 2026-12-07 — Model choice per run

`--model <name>` (or `REVIEWDESK_MODEL`; the flag wins, an empty variable counts as unset) picks the model Claude Code uses for every call: Triage, Learn and the connection test. With neither, no `--model` is passed and Claude Code's default applies, as before. Names must match `^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]*$` (aliases, full names, `[1m]` suffixes, provider ids), which keeps shell characters out of the Windows `claude.cmd` shim.

The model rides on `ClaudeExecutable.modelName`, which `createServer` sets once from its `claudeModelName` option and which every route, feature and `runClaude` already receive; `spawnClaude` turns it into `--model <name>`. The cache key includes it (`buildCacheKey`'s optional `modelName`, passed by triage's per-file key and Learn's prompt key), so switching models never returns another model's answer. With no model the key is unchanged, so caches written before this change still hit. The model is printed at startup, not shown in the top bar: the web has no endpoint that reports it yet.

## 2026-12-07 — Decisions: sources, and what the server checks

`POST /api/decisions` streams `started` (with a summary of the sources found) then `completed` or `failed`. It is one Claude call (300 s timeout), cached by a hash of the whole prompt plus the model, so a new log line or transcript message is a new call and nothing else is.

Sources, in PLAN.md's order:
1. **`.ai/decisions.jsonl`**, read leniently: only `id`, `title` and `chosen` are required, alternatives may be strings or `{option}`, an unknown risk becomes `medium`, a broken line is counted and shown, and a repeated id keeps its latest line. Read up to 1 MB.
2. **Claude Code transcripts** from `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<repo path with non-alphanumerics as "-">`, folder matched without regard to case (Windows drive letters differ). Only the 5 newest sessions modified since the **last commit**, and only messages written since then: those built the uncommitted change. Sent: what the developer typed, and the assistant's text and reasoning. Not sent: tool calls, tool output, subagent sidechains, slash-command plumbing, `<system-reminder>` blocks. Each message is cut at 2,000 characters and the newest 60,000 characters are kept. Transcripts may hold anything the developer pasted; they go only to the `claude` CLI, like diffs.
3. **The diff**, with Learn's exclusions plus the log file itself, 4,000 characters per file and 40,000 in all; files past that are listed by name.

**Inferring from the diff is off while the log has entries** (deviation from a looser reading of PLAN.md). The milestone's test is "with a log, no invented extras"; the diff is then sent only so Claude can fill in files.

The server, not Claude, decides what is true:
- A `log` decision must match a log id; it keeps the log's risk, files and timestamp. Claude only shortens labels, picks an area, fills `whyRejected` and adds edges. Log entries Claude leaves out are added back as written (area "Other"). Every log entry is shown even past the 25 cap.
- A `transcript` decision's evidence must be found (case, quotes, whitespace and `…` gaps ignored) in one message; that message's time dates the decision. If not found it is shown with a warning, not dropped. With no transcript sent, it is treated as inferred.
- An `inferred` decision's evidence must be a line of a sent diff, optionally prefixed with `path:line`; otherwise it carries the same warning.
- Unknown-id log decisions, inferred ones while a log exists, and decisions past the cap are removed and counted in the UI. Edges to removed decisions, self-edges and a second edge between the same pair are dropped: Claude tends to return "A led_to B" and "B depends_on A" together, which drew a loop.
- Word limits are strict in the prompt and loose in the zod schema (title 9 words, chosen 15, reason 45), so one long label doesn't fail the run.

Field names are camelCase (`whyRejected`), and decisions also carry `timestamp` and `isEvidenceVerified`.

## 2026-12-07 — Decisions: map layout

elk (layered, left to right) only assigns **columns** to connected decisions; a lane placement step then puts each area in its own horizontal lane, each connected decision at its column's first free row, and unconnected decisions in the remaining cells, wrapping at 4 columns. Plain elk compound nodes can't keep lanes as horizontal bands, and laying out a flat graph then forcing lanes would break the left-to-right order.

`depends_on` is laid out reversed (the thing needed sits left, like the cause of `led_to`), and draws its arrowhead at the start so it still points from the dependent to what it needs. Fill is risk (red, amber, gray); border is source (solid log, dotted transcript, dashed inferred). A node whose evidence wasn't found shows a "?".

On the Decisions tab, clicking a sidebar file highlights the decisions that touched it (and dims the rest) instead of switching to the Diff tab; clicking it again clears it. File links in the side panel still open the diff. React Flow v13 needs `forceColorMode="light"`, or it follows a dark system theme and paints a black canvas.

## 2026-12-07 — Milestone 3 check on a real change

Same scratch repo as Milestone 2 (a Postgres job queue with `SKIP LOCKED`, a partial-index migration, `p-retry`), with the real `claude` CLI:
- With a 3-line `.ai/decisions.jsonl`: exactly those 3 decisions, ids, risks and times as logged, no extras; 10–11 s, $0.05–0.08. A rerun came from cache.
- Without the log: 6 decisions inferred from the diff, all dashed, every evidence line found in the diff; 13 s, $0.05.
- Checked in headless Chrome: lanes, colors, borders, the fork panel (question, chosen option highlighted, rejected one grayed with its reason), file links, sidebar highlighting and the timeline.

## 2026-12-07 — Switching repository from the UI, and dark theme

The repository name in the top bar opens a picker: paste a path (quotes from Windows "Copy as path" and `~` are accepted), pick a recent one, or browse folders (folders with a `.git` entry are marked). `POST /api/repository` opens the new repository first, so a folder that isn't one leaves the current repository in place; on success the page reloads, because every run result on it belongs to the old repository. Routes ask the snapshot store for the path on every request instead of capturing it at start. The 10 most recent repositories are kept in `~/.reviewdesk/recent-repositories.json` (per user, since it lists repositories). If the server starts outside a repository, the picker opens on its own. A run already streaming keeps the snapshot it started with.

The UI is dark only (the user asked for dark mode, not a toggle).

## 2026-12-07 — Staging from the sidebar, and the score's reasoning above the diff

The sidebar has VS Code's two groups, "Staged Changes" and "Changes", with + / − on hover per file and per group. A partly staged file is listed in both groups. Staging is whole files only (no hunks). Stage is `git add -A -- :(literal)<path>`; unstage is `git reset -q HEAD -- <path>`, or `git rm --cached` before the first commit. A rename stages or unstages its old path too. The server accepts only paths it currently lists as changed, and answers with a fresh read of the working tree. The diff shown is still the whole change against HEAD (staged and unstaged together), which is what triage scored, so staging doesn't change a file's diff hash or its Reviewed tick.

The Diff tab no longer shows Git's header lines (`diff --git`, `index`, `---`, `+++`); in their place it shows the triage result for the file: score, tier, category, reason, what changed, what to watch for and confidence.

## 2026-12-07 — Why a file changed, from the coding agent's session history

Reviewdesk reads Claude Code's own session files to show, for each changed file, the request that led to its edits. Triage then checks each diff against those requests. It needs no setup:
- **Where it looks:** every Claude Code config folder on the machine (`CLAUDE_CONFIG_DIR`, `~/.claude`, `~/.claude-*`), so a second account is covered.
- **Which sessions:** those for the repository folder or any of its subfolders.
- **Helper agents:** their edits come from `<session>/subagents/*.jsonl`, traced back to the developer's message through the `toolUseId` in each `.meta.json`.

An edit counts only when it was made with `Edit`, `Write`, `MultiEdit` or `NotebookEdit`. Changes made through shell commands leave no file path, so those files show "No recorded Claude edit".

**Time window:** only edits since the last commit count. The task as a whole also includes each session's last 3 requests from before the commit, because a session that goes on past a commit often states the task before it.

**What gets filtered out:**
- slash-command plumbing, compaction summaries, meta messages and IDE tags;
- the agent's commentary about its own process ("Let me check…", "That edit didn't apply…").

**Reading cost:** parsed files stay in memory until their size or modification time changes. The first read is about 150 ms on a 10 MB session; after that it takes about 3 ms.

**Diff tab:** a "Why this changed" block shows the latest request (earlier ones on demand), the helper agent's task, and what Claude said while editing. It needs no Claude call, so it shows before triage. With no session history it isn't shown at all.

**Triage prompt (version 2):**
- adds `<task>` and a per-file `<author-intent>`;
- asks for `intentMatch` (`matches`, `beyond-request` or `unclear`) and a short `intentNote`;
- scores "beyond-request" at least 6;
- marks those files with an amber dot in the sidebar.

Without session history the prompt is the diff-only one. Session text has the prompt's section tags swapped for look-alikes, so quoted text can't close a section. Errors reading sessions are logged and triage carries on without them.

**Cache key:** each file's key includes its own requests and notes, plus the task as it stood at the file's last edit. A new message therefore re-scores only files without recorded edits.
