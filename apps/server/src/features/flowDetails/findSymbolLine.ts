const IDENTIFIER_PATTERN = /[A-Za-z_$][\w$]*/g;

function escapeRegularExpression(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// The 1-based line where a symbol is defined in a file: a declaration if there is one ("function loader",
// "const loader =", "loader(", "def loader"), else the first line naming it. "RiskRepository.findById" looks for its
// last part. Null when the file doesn't name it at all.
export function findSymbolLine(fileText: string, symbol: string): number | null {
  const symbolName = symbol.match(IDENTIFIER_PATTERN)?.at(-1);
  if (!symbolName) return null;
  const escapedName = escapeRegularExpression(symbolName);
  const declarationPattern = new RegExp(
    `(?:\\b(?:function\\*?|class|def|fn|func|interface|type|enum|const|let|var|async)\\s+${escapedName}\\b)|(?:^\\s*(?:export\\s+)?(?:public\\s+|private\\s+|protected\\s+|static\\s+|async\\s+)*${escapedName}\\s*[(=:<])`,
  );
  const mentionPattern = new RegExp(`(?<![\\w$])${escapedName}(?![\\w$])`);
  const fileLines = fileText.split("\n");
  const declarationIndex = fileLines.findIndex((fileLine) => declarationPattern.test(fileLine));
  if (declarationIndex !== -1) return declarationIndex + 1;
  const mentionIndex = fileLines.findIndex((fileLine) => mentionPattern.test(fileLine));
  return mentionIndex === -1 ? null : mentionIndex + 1;
}
