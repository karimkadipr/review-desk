import type { ReactNode } from "react";

type SegmentedControlOption<Value extends string> = {
  value: Value;
  label: ReactNode;
  title: string;
};

type SegmentedControlProps<Value extends string> = {
  options: readonly SegmentedControlOption<Value>[];
  value: Value;
  onChange: (value: Value) => void;
  ariaLabel: string;
};

export function SegmentedControl<Value extends string>({ options, value, onChange, ariaLabel }: SegmentedControlProps<Value>) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex h-7 shrink-0 rounded-md border border-border-default bg-canvas-inset p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex items-center gap-1 rounded px-2 text-xs ${
            option.value === value ? "bg-gray-800 font-medium text-gray-100" : "text-fg-muted hover:text-gray-100"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
