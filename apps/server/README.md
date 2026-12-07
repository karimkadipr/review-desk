# Reviewdesk

A local web app for reviewing large AI-generated changes. It reads your Git working tree (staged, unstaged and untracked files) and uses your own Claude Code login to:

- **Triage**: score every changed file 1–10 for review priority, with reasons.
- **Learn**: explain the new technologies, APIs and patterns the change uses.
- **Decisions**: show the decisions the AI made as a graph.

Nothing calls Claude until you press a Run button. Results are cached in `.reviewdesk/` in your repository.

## Requirements

- Node.js 20 or newer.
- Git.
- [Claude Code](https://docs.claude.com/en/docs/claude-code) installed and logged in: run `claude` once in a terminal and log in. Reviewdesk calls `claude -p` with no tools; it never sees an API key or token.

## Usage

```sh
cd my-repo
npx reviewdesk [repository-path] [--port <number>] [--model <name>] [--no-open]
```

- `repository-path`: the repository to review. Defaults to the current folder. You can switch to another one at any time by clicking the repository name in the top bar.
- `--port <number>`: the port to listen on, on `127.0.0.1` only. Defaults to 4317 (or `REVIEWDESK_PORT`).
- `--model <name>`: the Claude model for Triage, Learn and Decisions, as an alias (`sonnet`, `haiku`, `opus`) or a full model name. Defaults to `REVIEWDESK_MODEL`, then to Claude Code's own default. Each model has its own cache.
- `--no-open`: don't open a browser; open the printed address yourself.

Press Ctrl+C to stop.

## Files Reviewdesk never sends

`.env*`, `*.pem`, `*.key` and other secret-looking files are listed as excluded and never read. Add rules for your repository in an optional `.review-tiers.yml` (`always_high` / `always_low` glob lists).
