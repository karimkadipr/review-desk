import type { ReactNode } from "react";
import type { Impact, ImpactHandling } from "@reviewdesk/shared";
import { IMPACT_HANDLING_TEXT, IMPACT_KIND_LABELS, SEVERITY_LABELS } from "../../reviewSignals/constants";
import { FileLocation } from "../../reviewSignals/FileLocation";
import { ReviewToggleButton } from "../../review/ReviewControls";
import type { ItemReviewStatus } from "../../review/reviewItems";
import { SeverityDot } from "../../reviewSignals/SeverityDot";

type ImpactPanelProps = {
  impact: Impact;
  reviewStatus: ItemReviewStatus;
  onReviewedChange: (isReviewed: boolean) => void;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
};

const HANDLING_ORDER: Record<ImpactHandling, number> = { "not-updated": 0, unclear: 1, updated: 2 };

// One impact, always in the same order: what changed and what could break, then every user of it with whether the
// branch updated it (the ones it didn't first), then where the changed thing lives.
export function ImpactPanel({ impact, reviewStatus, onReviewedChange, openableFilePaths, onFileOpen }: ImpactPanelProps) {
  const dependents = [...impact.dependents].sort((first, second) => HANDLING_ORDER[first.handling] - HANDLING_ORDER[second.handling]);
  return (
    <article className="mx-auto w-full max-w-5xl space-y-5 px-6 py-5">
      <header className="space-y-2">
        <p className="flex items-center gap-2 text-xs text-fg-muted">
          <span className="flex items-center gap-1.5 font-medium text-gray-200">
            <SeverityDot severity={impact.risk} />
            {SEVERITY_LABELS[impact.risk]} risk
          </span>
          <span>· {IMPACT_KIND_LABELS[impact.kind]}</span>
        </p>
        <div className="flex items-start gap-4">
          <h2 className="min-w-0 flex-1 text-xl font-semibold leading-7 text-gray-100">{impact.title}</h2>
          <ReviewToggleButton status={reviewStatus} onReviewedChange={onReviewedChange} hasShortcut />
        </div>
      </header>

      <div className="grid gap-2 md:grid-cols-2">
        <StoryBox label="What changed">{impact.whatChanged}</StoryBox>
        <StoryBox label="What could break" isEmphasized>
          {impact.whatCouldBreak}
        </StoryBox>
      </div>

      <PanelSection title="Code that uses it" count={dependents.length}>
        <ul className="divide-y divide-border-muted rounded-md border border-border-default">
          {dependents.map((dependent) => {
            const handlingText = IMPACT_HANDLING_TEXT[dependent.handling];
            return (
              <li key={`${dependent.path}:${dependent.note}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 px-3 py-2">
                <span className={`text-xs font-medium ${handlingText.className}`}>{handlingText.label}</span>
                <span className="min-w-0 space-y-0.5">
                  <FileLocation filePath={dependent.path} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
                  <span className="block text-sm text-fg-muted">{dependent.note}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </PanelSection>

      <PanelSection title="Where it lives" count={impact.paths.length}>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          {impact.paths.map((impactPath) => (
            <FileLocation key={impactPath} filePath={impactPath} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
          ))}
        </p>
      </PanelSection>
    </article>
  );
}

function PanelSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-border-muted pt-3">
      <h3 className="text-xs font-medium text-fg-muted">
        {title}
        <span className="ml-1.5 tabular-nums">{count}</span>
      </h3>
      {count > 0 ? children : <p className="text-sm text-gray-600">None found</p>}
    </section>
  );
}

function StoryBox({ label, isEmphasized = false, children }: { label: string; isEmphasized?: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-md border px-3 py-2.5 ${isEmphasized ? "border-border-default bg-canvas-subtle" : "border-border-muted"}`}>
      <p className={`mb-1 text-xs font-medium ${isEmphasized ? "text-gray-200" : "text-fg-muted"}`}>{label}</p>
      <p className={`text-sm leading-6 ${isEmphasized ? "font-medium text-gray-50" : "text-gray-300"}`}>{children}</p>
    </div>
  );
}
