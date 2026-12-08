import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

// 16px line icons drawn on a 16-unit grid, so they sit on the text baseline like GitHub's.
function Icon({ size = 16, children, ...svgProps }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...svgProps}
      className={`shrink-0 ${svgProps.className ?? ""}`}
    >
      {children}
    </svg>
  );
}

export function ChevronDownIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M4 6l4 4 4-4" />
    </Icon>
  );
}

export function ChevronRightIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M6 4l4 4-4 4" />
    </Icon>
  );
}

export function FolderIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps} fill="currentColor" stroke="none">
      <path d="M1.75 2.5h4.1c.4 0 .78.18 1.03.5l.84 1.05c.1.12.24.2.4.2h6.13c.69 0 1.25.56 1.25 1.25v7.25c0 .69-.56 1.25-1.25 1.25H1.75C1.06 14 .5 13.44.5 12.75v-9C.5 3.06 1.06 2.5 1.75 2.5z" />
    </Icon>
  );
}

export function FolderOpenIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps} fill="currentColor" stroke="none">
      <path d="M1.75 2.5h4.1c.4 0 .78.18 1.03.5l.84 1.05c.1.12.24.2.4.2h5.13c.69 0 1.25.56 1.25 1.25V6.5H4.3c-.5 0-.95.3-1.15.76L.5 13.1V3.75C.5 3.06 1.06 2.5 1.75 2.5zM4.3 7.5h10.95c.54 0 .9.55.69 1.05l-1.9 4.5c-.2.47-.65.95-1.15.95H1.3c-.54 0-.9-.55-.69-1.05l2.15-4.5c.22-.57.95-.95 1.54-.95z" />
    </Icon>
  );
}

export function FileIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M3.75 1.75h5l3.5 3.5v8.25c0 .41-.34.75-.75.75h-7.75a.75.75 0 01-.75-.75v-11c0-.41.34-.75.75-.75z" />
      <path d="M8.75 1.75v3.5h3.5" />
    </Icon>
  );
}

export function SearchIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25L14 14" />
    </Icon>
  );
}

export function CopyIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.25" />
      <path d="M10.75 5.25V3.5c0-.69-.56-1.25-1.25-1.25h-6c-.69 0-1.25.56-1.25 1.25v6c0 .69.56 1.25 1.25 1.25h1.75" />
    </Icon>
  );
}

export function CheckIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M3 8.5l3 3 7-7" />
    </Icon>
  );
}

export function CheckCircleIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M5.5 8.25l1.75 1.75 3.25-3.5" />
    </Icon>
  );
}

export function AlertIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M7.13 2.5a1 1 0 011.74 0l5.5 9.75a1 1 0 01-.87 1.5h-11a1 1 0 01-.87-1.5z" />
      <path d="M8 6.25v3" />
      <path d="M8 11.5h.01" />
    </Icon>
  );
}

export function QuestionIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M6.25 6.25a1.75 1.75 0 113.1 1.1c-.55.5-1.35.85-1.35 1.65" />
      <path d="M8 11.25h.01" />
    </Icon>
  );
}

export function SyncIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M13.25 6.5A5.25 5.25 0 003.5 4.5" />
      <path d="M2.75 9.5a5.25 5.25 0 009.75 2" />
      <path d="M3.25 2.25V4.75h2.5" />
      <path d="M12.75 13.75v-2.5h-2.5" />
    </Icon>
  );
}

export function BranchIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="4.5" cy="3.5" r="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" />
      <circle cx="11.5" cy="5" r="1.5" />
      <path d="M4.5 5v6" />
      <path d="M11.5 6.5c0 2.5-2.5 3-5.5 4.5" />
    </Icon>
  );
}

export function RepoIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M3 13V3c0-.69.56-1.25 1.25-1.25h8.5V11.5H4.25C3.56 11.5 3 12.06 3 12.75s.56 1.25 1.25 1.25h1.25" />
      <path d="M8 12.75v2l1.25-.75 1.25.75v-2" />
    </Icon>
  );
}

export function KebabIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps} fill="currentColor" stroke="none">
      <circle cx="3" cy="8" r="1.25" />
      <circle cx="8" cy="8" r="1.25" />
      <circle cx="13" cy="8" r="1.25" />
    </Icon>
  );
}

export function PlusIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M8 3v10M3 8h10" />
    </Icon>
  );
}

export function MinusIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M3 8h10" />
    </Icon>
  );
}

export function CommentIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M2.75 2.75h10.5c.41 0 .75.34.75.75v7c0 .41-.34.75-.75.75H8l-3 2.5v-2.5H2.75a.75.75 0 01-.75-.75v-7c0-.41.34-.75.75-.75z" />
    </Icon>
  );
}

export function ListIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" />
    </Icon>
  );
}

export function TreeIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M2.5 3h5M5.5 8h8M5.5 13h8M3.5 3v10h2M3.5 8h2" />
    </Icon>
  );
}

// GitHub's file-status squares: the change kind at a glance, coloured only by meaning.
export function ChangeKindIcon({ changeKind, ...iconProps }: IconProps & { changeKind: string }) {
  if (changeKind === "added" || changeKind === "untracked") {
    return (
      <Icon {...iconProps} className={`text-success-fg ${iconProps.className ?? ""}`}>
        <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.75" />
        <path d="M8 5.25v5.5M5.25 8h5.5" />
      </Icon>
    );
  }
  if (changeKind === "deleted") {
    return (
      <Icon {...iconProps} className={`text-danger-fg ${iconProps.className ?? ""}`}>
        <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.75" />
        <path d="M5.25 8h5.5" />
      </Icon>
    );
  }
  if (changeKind === "renamed") {
    return (
      <Icon {...iconProps} className={`text-fg-muted ${iconProps.className ?? ""}`}>
        <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.75" />
        <path d="M5.25 8h5.5M8.5 5.75L10.75 8 8.5 10.25" />
      </Icon>
    );
  }
  if (changeKind === "unmerged") {
    return (
      <Icon {...iconProps} className={`text-danger-fg ${iconProps.className ?? ""}`}>
        <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.75" />
        <path d="M8 5v3.5M8 10.75h.01" />
      </Icon>
    );
  }
  return (
    <Icon {...iconProps} className={`text-attention-fg ${iconProps.className ?? ""}`}>
      <rect x="2.25" y="2.25" width="11.5" height="11.5" rx="1.75" />
      <circle cx="8" cy="8" r="1.5" fill="currentColor" />
    </Icon>
  );
}

// Big-picture icons: the layers a flow passes through and the kinds of thing a branch builds.
export function MonitorIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <rect x="1.75" y="2.25" width="12.5" height="8.5" rx="1.25" />
      <path d="M5.5 13.75h5M8 10.75v3" />
    </Icon>
  );
}

export function PlugIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M5.5 1.75v3M10.5 1.75v3M3.75 4.75h8.5v2.5a4.25 4.25 0 01-8.5 0v-2.5zM8 11.5v2.75" />
    </Icon>
  );
}

export function ServerIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <rect x="2" y="2.25" width="12" height="5" rx="1" />
      <rect x="2" y="8.75" width="12" height="5" rx="1" />
      <path d="M4.5 4.75h.01M4.5 11.25h.01" />
    </Icon>
  );
}

export function DatabaseIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <ellipse cx="8" cy="3.5" rx="5.25" ry="1.75" />
      <path d="M2.75 3.5v9c0 .97 2.35 1.75 5.25 1.75s5.25-.78 5.25-1.75v-9M2.75 8c0 .97 2.35 1.75 5.25 1.75S13.25 8.97 13.25 8" />
    </Icon>
  );
}

export function StackIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M8 1.75l6 3-6 3-6-3 6-3zM2 8l6 3 6-3M2 11.25l6 3 6-3" />
    </Icon>
  );
}

export function GlobeIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M1.75 8h12.5M8 1.75c1.8 1.7 2.6 3.8 2.6 6.25S9.8 12.55 8 14.25C6.2 12.55 5.4 10.45 5.4 8S6.2 3.45 8 1.75z" />
    </Icon>
  );
}

export function CubeIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M8 1.75l5.5 3v6.5L8 14.25l-5.5-3v-6.5L8 1.75zM2.5 4.75L8 7.75l5.5-3M8 7.75v6.5" />
    </Icon>
  );
}

export function TableIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <rect x="1.75" y="2.25" width="12.5" height="11.5" rx="1.25" />
      <path d="M1.75 6h12.5M1.75 9.75h12.5M6 6v7.75" />
    </Icon>
  );
}

export function ClockIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.5V8l2.25 1.5" />
    </Icon>
  );
}

export function GearIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      {/* A cog (Lucide's "settings", ISC), drawn on a 24 grid and scaled down: the stroke is widened to stay 1.5. */}
      <g transform="scale(0.6667)" strokeWidth={2.25}>
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </g>
    </Icon>
  );
}

export function CodeIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5" />
    </Icon>
  );
}

export function BracesIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M5.5 2.25c-1.5 0-2 .6-2 1.75v1.5c0 1-.5 1.75-1.5 2.5 1 .75 1.5 1.5 1.5 2.5V12c0 1.15.5 1.75 2 1.75M10.5 2.25c1.5 0 2 .6 2 1.75v1.5c0 1 .5 1.75 1.5 2.5-1 .75-1.5 1.5-1.5 2.5V12c0 1.15-.5 1.75-2 1.75" />
    </Icon>
  );
}

export function XIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Icon>
  );
}

export function ArrowRightIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps}>
      <path d="M2.5 8h11M9.5 4l4 4-4 4" />
    </Icon>
  );
}

export function PlayIcon(iconProps: IconProps) {
  return (
    <Icon {...iconProps} fill="currentColor" stroke="none">
      <path d="M4.5 2.75v10.5L13 8 4.5 2.75z" />
    </Icon>
  );
}
