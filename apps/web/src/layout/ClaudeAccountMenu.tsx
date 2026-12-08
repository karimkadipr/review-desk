import { useState } from "react";
import type { ClaudeAccountResponse } from "@reviewdesk/shared";
import { useClaudeAccount } from "../api/useClaudeAccount";
import { AlertIcon, ChevronDownIcon, SyncIcon } from "../ui/icons";
import { useCloseOnOutsideClick } from "../ui/useCloseOnOutsideClick";

const CLAUDE_ACCENT_COLOR = "#d97757";

const CHIP_CLASSES =
  "flex h-7 cursor-pointer list-none items-center gap-1.5 rounded-md border px-2 text-xs [&::-webkit-details-marker]:hidden";

// Which Claude account the analyses run on, in the top bar: the email and plan, and in its menu how to switch.
export function ClaudeAccountMenu() {
  const { claudeAccountQuery, recheckClaudeAccount } = useClaudeAccount();
  const menuRef = useCloseOnOutsideClick();
  if (claudeAccountQuery.isPending) return null;
  const claudeAccount: ClaudeAccountResponse = claudeAccountQuery.data ?? {
    status: "unknown",
    message: `Couldn't ask Reviewdesk's server: ${claudeAccountQuery.error?.message ?? "no answer"}`,
  };

  return (
    <details ref={menuRef} className="relative">
      <AccountChip claudeAccount={claudeAccount} />
      <div className="absolute right-0 z-30 mt-1 w-96 space-y-3 rounded-md border border-border-default bg-canvas-subtle p-3 text-sm shadow-xl shadow-black/50">
        <AccountDetails claudeAccount={claudeAccount} />
        <SwitchAccountHelp onRecheck={recheckClaudeAccount} />
      </div>
    </details>
  );
}

function AccountChip({ claudeAccount }: { claudeAccount: ClaudeAccountResponse }) {
  if (claudeAccount.status === "signed-in") {
    const accountName = claudeAccount.email ?? "Claude account";
    return (
      <summary
        title={`Claude runs on ${accountName}`}
        className={`${CHIP_CLASSES} border-border-default bg-gray-900 text-gray-100 hover:bg-gray-800`}
      >
        <span
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-canvas uppercase"
          style={{ backgroundColor: CLAUDE_ACCENT_COLOR }}
        >
          {accountName.charAt(0)}
        </span>
        <span className="max-w-48 truncate">{accountName}</span>
        {claudeAccount.planName && (
          <span className="rounded-full bg-neutral-muted px-1.5 py-px text-[11px] font-medium">{claudeAccount.planName}</span>
        )}
        <ChevronDownIcon size={12} className="text-fg-muted" />
      </summary>
    );
  }
  return (
    <summary
      title={claudeAccount.status === "signed-out" ? "Claude Code isn't signed in" : claudeAccount.message}
      className={`${CHIP_CLASSES} border-attention-fg/50 bg-attention-fg/10 text-attention-fg hover:bg-attention-fg/20`}
    >
      <AlertIcon size={13} />
      {claudeAccount.status === "signed-out" ? "Not signed in to Claude" : "Claude account unknown"}
      <ChevronDownIcon size={12} />
    </summary>
  );
}

function AccountDetails({ claudeAccount }: { claudeAccount: ClaudeAccountResponse }) {
  if (claudeAccount.status === "unknown") {
    return (
      <div className="space-y-1">
        <p className="font-semibold text-gray-100">Couldn't tell which Claude account is used</p>
        <p className="text-xs text-fg-muted">{claudeAccount.message}</p>
      </div>
    );
  }
  if (claudeAccount.status === "signed-out") {
    return (
      <div className="space-y-1">
        <p className="font-semibold text-gray-100">Claude Code isn't signed in</p>
        <p className="text-xs text-fg-muted">
          Analyses can't run until it is. Run <code className="text-gray-200">claude</code> in a terminal and sign in with
          your Claude account.
        </p>
        {claudeAccount.configDirectory && <DetailRow label="Config folder" value={claudeAccount.configDirectory} isCode />}
      </div>
    );
  }
  // A personal account's organization is named after its email: nothing new to show.
  const organizationName =
    claudeAccount.organizationName && !claudeAccount.organizationName.startsWith(`${claudeAccount.email}'s`)
      ? claudeAccount.organizationName
      : null;
  return (
    <div className="space-y-2">
      <div>
        <p className="font-semibold text-gray-100">Claude account</p>
        <p className="text-xs text-fg-muted">Every analysis runs through Claude Code on this account and uses its plan's usage.</p>
      </div>
      <dl className="space-y-1">
        {claudeAccount.email && <DetailRow label="Email" value={claudeAccount.email} />}
        {claudeAccount.planName && <DetailRow label="Plan" value={claudeAccount.planName} />}
        {organizationName && <DetailRow label="Organization" value={organizationName} />}
        <DetailRow label="Signed in with" value={claudeAccount.authMethod === "claude.ai" ? "Claude account" : claudeAccount.authMethod} />
        {claudeAccount.configDirectory && <DetailRow label="Config folder" value={claudeAccount.configDirectory} isCode />}
      </dl>
    </div>
  );
}

function DetailRow({ label, value, isCode = false }: { label: string; value: string; isCode?: boolean }) {
  return (
    <div className="flex gap-3 text-xs">
      <dt className="w-24 shrink-0 text-fg-muted">{label}</dt>
      <dd className={`min-w-0 break-all text-gray-100 ${isCode ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function SwitchAccountHelp({ onRecheck }: { onRecheck: () => Promise<void> }) {
  const [isRechecking, setIsRechecking] = useState(false);
  async function recheck() {
    setIsRechecking(true);
    try {
      await onRecheck();
    } finally {
      setIsRechecking(false);
    }
  }
  return (
    <div className="flex items-start gap-3 border-t border-border-muted pt-3">
      <p className="text-xs text-fg-muted">
        To use another account, run <code className="text-gray-200">claude /login</code> in a terminal, or start Reviewdesk with{" "}
        <code className="text-gray-200">CLAUDE_CONFIG_DIR</code> set to that account's folder.
      </p>
      <button
        type="button"
        onClick={recheck}
        disabled={isRechecking}
        className="flex shrink-0 items-center gap-1 rounded-md border border-border-default bg-gray-900 px-2 py-1 text-xs font-medium text-gray-100 hover:bg-gray-800 disabled:text-fg-muted"
      >
        <SyncIcon size={12} className={isRechecking ? "animate-spin" : ""} />
        Check again
      </button>
    </div>
  );
}
