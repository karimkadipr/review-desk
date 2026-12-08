import { useState } from "react";
import { TRIAGE_RULES_MAX_CHARACTERS } from "@reviewdesk/shared";
import { useTriageRules } from "../../api/useTriageRules";
import { ChevronDownIcon, ChevronRightIcon } from "../../ui/icons";

const RULES_PLACEHOLDER = `One rule per line, in plain words. For example:
If a file only changes UI elements (layout, styling, copy), score it 1–3.
Anything under payments/ is Must read.
Test files score at most 4 unless they delete tests.`;

type TriageRulesBoxProps = {
  hasResults: boolean;
};

// The reviewer's say in how files are scored: plain-words rules, added to what Claude is told for this repository.
export function TriageRulesBox({ hasResults }: TriageRulesBoxProps) {
  const { triageRulesQuery, triageRulesMutation } = useTriageRules();
  const savedRulesText = triageRulesQuery.data?.rulesText ?? "";
  const [isOpen, setIsOpen] = useState(false);
  const [draftRulesText, setDraftRulesText] = useState<string | null>(null);
  const [isJustSaved, setIsJustSaved] = useState(false);

  const editedRulesText = draftRulesText ?? savedRulesText;
  const hasUnsavedChanges = draftRulesText !== null && draftRulesText.trim() !== savedRulesText;
  const ruleCount = savedRulesText.split("\n").filter((ruleLine) => ruleLine.trim()).length;

  function saveRules() {
    triageRulesMutation.mutate(editedRulesText, {
      onSuccess: () => {
        setDraftRulesText(null);
        setIsJustSaved(true);
      },
    });
  }

  return (
    <section className={`mx-4 mt-3 ${isOpen ? "rounded-md border border-border-default" : ""}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex w-full items-center gap-2 text-left text-sm ${isOpen ? "border-b border-border-muted px-4 py-2" : "py-1"}`}
      >
        <span className="text-fg-muted">{isOpen ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}</span>
        <span className="font-medium text-gray-200">Your rules</span>
        <span className="text-fg-muted">
          {triageRulesQuery.isPending
            ? ""
            : ruleCount === 0
              ? "Tell triage how you want files scored in this repository"
              : `${ruleCount} ${ruleCount === 1 ? "rule" : "rules"} added to every triage run`}
        </span>
        {hasUnsavedChanges && <span className="ml-auto text-xs text-attention-fg">Unsaved changes</span>}
      </button>
      {isOpen && (
        <div className="space-y-3 px-4 py-3">
          <p className="text-fg-muted">
            Claude follows these over its built-in scoring guide. A change that does more than you asked is still flagged
            and scored at least 6. Saved in this repository's <code className="font-mono text-xs">.reviewdesk</code> folder,
            which Git ignores.
          </p>
          <textarea
            value={editedRulesText}
            onChange={(changeEvent) => {
              setDraftRulesText(changeEvent.target.value);
              setIsJustSaved(false);
            }}
            placeholder={RULES_PLACEHOLDER}
            maxLength={TRIAGE_RULES_MAX_CHARACTERS}
            rows={6}
            disabled={triageRulesQuery.isPending}
            className="block w-full resize-y rounded-md border border-border-default bg-canvas px-3 py-2 font-mono text-[13px] leading-5 text-gray-100 placeholder:text-fg-muted focus:border-accent-fg focus:outline-none focus:ring-1 focus:ring-accent-fg"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={saveRules}
              disabled={!hasUnsavedChanges || triageRulesMutation.isPending}
              className="flex h-8 items-center rounded-md border border-white/10 bg-primary-button px-3 text-sm font-medium text-white hover:bg-primary-button-hover disabled:opacity-50"
            >
              {triageRulesMutation.isPending ? "Saving…" : "Save rules"}
            </button>
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={() => setDraftRulesText(null)}
                className="flex h-8 items-center rounded-md border border-border-default bg-gray-900 px-3 text-sm font-medium text-gray-100 hover:bg-gray-800"
              >
                Discard
              </button>
            )}
            <span className="text-xs text-fg-muted">
              {triageRulesMutation.error
                ? <span className="text-danger-fg">Couldn't save: {triageRulesMutation.error.message}</span>
                : isJustSaved
                  ? hasResults
                    ? "Saved. Run triage again to re-score every file with your rules."
                    : "Saved. Your rules apply to the next triage run."
                  : `${editedRulesText.length} / ${TRIAGE_RULES_MAX_CHARACTERS}`}
            </span>
          </div>
          {triageRulesQuery.error && (
            <p className="text-danger-fg">Couldn't load your rules: {triageRulesQuery.error.message}</p>
          )}
        </div>
      )}
    </section>
  );
}
