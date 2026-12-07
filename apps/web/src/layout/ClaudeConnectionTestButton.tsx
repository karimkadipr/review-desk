import { useClaudeConnectionTestMutation } from "../api/useClaudeConnectionTestMutation";

export function ClaudeConnectionTestButton() {
  const claudeConnectionTestMutation = useClaudeConnectionTestMutation();

  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      {claudeConnectionTestMutation.isSuccess && (
        <span className="truncate text-green-400" title={claudeConnectionTestMutation.data.greeting}>
          Claude OK · “{claudeConnectionTestMutation.data.greeting}” ·{" "}
          {(claudeConnectionTestMutation.data.durationMilliseconds / 1000).toFixed(1)} s · $
          {claudeConnectionTestMutation.data.costUsd.toFixed(3)}
        </span>
      )}
      {claudeConnectionTestMutation.isError && (
        <span className="truncate text-red-400" title={claudeConnectionTestMutation.error.message}>
          {claudeConnectionTestMutation.error.message}
        </span>
      )}
      <button
        type="button"
        onClick={() => claudeConnectionTestMutation.mutate()}
        disabled={claudeConnectionTestMutation.isPending}
        className="shrink-0 rounded border border-gray-700 bg-gray-900 px-3 py-1 font-medium text-gray-300 hover:bg-gray-800 disabled:opacity-50"
      >
        {claudeConnectionTestMutation.isPending ? "Asking Claude…" : "Test Claude"}
      </button>
    </div>
  );
}
