import type { RedFlagKind, RedFlagSeverity } from "@reviewdesk/shared";

export const MAXIMUM_FLAGS_PER_KIND_PER_FILE = 5;
export const MAXIMUM_RED_FLAGS = 400;
export const MAXIMUM_EXCERPT_CHARACTERS = 200;

export const RED_FLAG_SEVERITIES: Record<RedFlagKind, RedFlagSeverity> = {
  "test-skipped": "high",
  "test-deleted": "high",
  "assertions-removed": "high",
  "check-removed": "high",
  "error-swallowed": "medium",
  "type-check-bypassed": "medium",
  unfinished: "medium",
  "placeholder-data": "medium",
  "debug-left": "low",
  "dependency-added": "low",
};

export const TEST_FILE_PATTERN =
  /(^|\/)(__tests__|__mocks__|tests?|specs?|e2e|cypress|playwright)\/|\.(test|spec|e2e|cy)\.[cm]?[jt]sx?$|_test\.(go|py|rb|exs?)$|(^|\/)test_[^/]+\.py$|Tests?\.(cs|java|kt|swift)$/i;

// Lines in a test file that turn a test off or narrow the run to one test.
export const TEST_SKIP_PATTERN =
  /\b(describe|it|test|context|suite)\.(skip|only|todo)\s*\(|\b(xit|xdescribe|xtest|fit|fdescribe)\s*\(|@pytest\.mark\.(skip|xfail)|@unittest\.skip|unittest\.skip\(|@(Disabled|Ignore)\b|\bt\.Skip(Now|f)?\(|\bpending\s*\(/;

export const ASSERTION_PATTERN = /\bexpect\s*\(|\bassert\w*\s*[(.]|\bassert\s|\.should\b|\bt\.(Error|Errorf|Fatal|Fatalf)\(|\bXCTAssert|\bverify\s*\(/;

// Calls that guard who may do what, or what data gets in. Removed without coming back elsewhere in the file, they
// are worth a look.
export const CHECK_PATTERN =
  /\b(require(Auth|Role|Roles|Login|Permission|User|Admin)\w*|authori[sz]e\w*|authenticate\w*|isAuthenticated|ensureAuth\w*|checkPermission\w*|hasPermission\w*|hasRole|canAccess\w*|isAdmin|verifyToken|verifySignature|csrf\w*|rateLimit\w*|safeParse|validate\w*|sanitize\w*|escapeHtml)\b|\b\w*[Ss]chema\.(safeParse|parse)\s*\(|@(PreAuthorize|Secured|RolesAllowed|login_required|permission_required)\b|\bguard(s)?\b\s*[:=(]/i;

export const SWALLOWED_ERROR_PATTERNS: readonly RegExp[] = [
  /\bcatch\s*(\([^)]*\))?\s*\{\s*\}/,
  /\bcatch\s*(\([^)]*\))?\s*\{\s*\/\/[^\n]*$/,
  /\.catch\s*\(\s*(\(\s*\w*\s*\)|\w+)\s*=>\s*(\{\s*\}|null|undefined|void 0|\[\]|false)\s*\)/,
  /\bexcept(\s+[\w.(), ]+)?(\s+as\s+\w+)?\s*:\s*pass\b/,
  /\brescue\s*(=>\s*\w+)?\s*;?\s*(nil|end)\b/,
  /\bif\s+err\s*!=\s*nil\s*\{\s*\}/,
  /\b_\s*=\s*err\b/,
];

export const TYPE_CHECK_BYPASS_PATTERN =
  /@ts-(ignore|nocheck|expect-error)|eslint-disable|biome-ignore|#\s*type:\s*ignore|#\s*noqa|#\s*pyright:\s*ignore|\/\/\s*nolint|@SuppressWarnings|\bas\s+any\b|:\s*any\b(?!\w)|<any>|\bas\s+unknown\s+as\b/;

export const UNFINISHED_PATTERN =
  /\b(TODO|FIXME|HACK|XXX)\b|not\s+(yet\s+)?implemented|NotImplementedError|\bunimplemented!|\btodo!\s*\(|throw new Error\(\s*["'`](TODO|stub)/i;

// Data that stands in for the real thing, outside tests: sample values, dummy users, a hardcoded result.
export const PLACEHOLDER_PATTERN =
  /lorem ipsum|\b(dummy|fake|mock(ed)?|sample|hard-?coded|stub(bed)?)(Data|User|Users|Response|Result|Value|Values|Id|Token|Key|Password|Email)?\b(?!\s*[=:]\s*(true|false)\b)|example\.(com|org)|\b(password123|changeme|secret123|test@test\.com|foo@bar\.com)\b/i;

// HTML and component attributes named placeholder are fine.
export const PLACEHOLDER_EXCEPTION_PATTERN = /placeholder\s*[=:]|\bimport\b|\bfrom\s+["']|jest\.mock|vi\.mock|\bmockResolvedValue/i;

export const DEBUG_PATTERN = /\bconsole\.(log|debug|trace)\s*\(|^\s*debugger\s*;?\s*$|\bbinding\.pry\b|\bpdb\.set_trace\(|\bbreakpoint\(\)|\bdd\(|\bvar_dump\(/;

// Manifests whose added lines are new or changed dependencies.
export const DEPENDENCY_MANIFEST_PATTERNS: readonly { fileName: RegExp; line: RegExp }[] = [
  { fileName: /(^|\/)package\.json$/, line: /^\s*"[@\w./-]+"\s*:\s*"(\^|~|>=|<|=)?\s*(\d|workspace:|npm:|git|https?:|file:|latest)/ },
  { fileName: /(^|\/)requirements[^/]*\.txt$/, line: /^\s*[A-Za-z0-9][\w.-]*\s*([=<>~!]=?|$|\[)/ },
  { fileName: /(^|\/)pyproject\.toml$/, line: /^\s*"?[A-Za-z0-9][\w.-]*"?\s*(=\s*["{]|[<>=~!]=)/ },
  { fileName: /(^|\/)go\.mod$/, line: /^\s*(require\s+)?[\w.-]+\.[\w.-]+\/[\w./-]+\s+v\d/ },
  { fileName: /(^|\/)Cargo\.toml$/, line: /^\s*[\w-]+\s*=\s*(["{])/ },
  { fileName: /(^|\/)Gemfile$/, line: /^\s*gem\s+["']/ },
  { fileName: /(^|\/)(build\.gradle(\.kts)?|pom\.xml)$/, line: /(implementation|api|compile\w*)\s*[("']|<artifactId>/ },
];

// Prose and data files: words like "any" or "TODO" in them are not code shortcuts.
export const NON_CODE_FILE_PATTERN = /\.(md|mdx|markdown|txt|rst|adoc|csv|tsv|svg|lock|log|snap|ya?ml|json|xml|html?)$/i;

// Storybook stories and fixtures are made of sample data on purpose.
export const SAMPLE_DATA_FILE_PATTERN = /\.(stories|story|fixture|fixtures|seed|seeds)\.[\w]+$|(^|\/)(fixtures?|seeds?|mocks?|__mocks__|stories|storybook|examples?|demo)\//i;
