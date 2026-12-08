import type { ReactNode } from "react";

type SectionProps = {
  title: string;
  count?: number;
  // Shown on the right of the heading: a legend, a link.
  aside?: ReactNode;
  children: ReactNode;
};

// The one section heading every page uses: hierarchy comes from type and space, not from a box around each part.
export function Section({ title, count, aside, children }: SectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-sm font-semibold text-gray-100">
          {title}
          {count !== undefined && <span className="ml-2 font-normal text-fg-muted tabular-nums">{count}</span>}
        </h2>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
