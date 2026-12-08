import { useClaudeConnectionTestMutation } from "../api/useClaudeConnectionTestMutation";

// Lives in the top bar's "More" menu: a one-off check that the Claude CLI answers, with what it cost.
export function ClaudeConnectionTestButton() {
  const claudeConnectionTestMutation = useClaudeConnectionTestMutation();

  return (
    <div className="space-y-2 text-xs">
      <p className="font-semibold text-gray-100">Claude connection</p>
      <p className="text-fg-muted">Sends a short message through the Claude CLI to check that triage can reach it.</p>
      <button
        type="button"
        onClick={() => claudeConnectionTestMutation.mutate()}
        disabled={claudeConnectionTestMutation.isPending}
        className="h-7 rounded-md border border-border-default bg-gray-900 px-3 font-medium text-gray-100 hover:bg-gray-800 disabled:text-fg-muted"
      >
        {claudeConnectionTestMutation.isPending ? "Checking…" : "Test connection"}
      </button>
      {claudeConnectionTestMutation.isSuccess && (
        <p className="text-gray-300">
          <span className="text-success-fg">Connected.</span> Replied “{claudeConnectionTestMutation.data.greeting}” in{" "}
          {(claudeConnectionTestMutation.data.durationMilliseconds / 1000).toFixed(1)} s, cost $
          {claudeConnectionTestMutation.data.costUsd.toFixed(3)}.
        </p>
      )}
      {claudeConnectionTestMutation.isError && (
        <p className="wrap-break-word text-danger-fg">{claudeConnectionTestMutation.error.message}</p>
      )}
    </div>
  );
}
