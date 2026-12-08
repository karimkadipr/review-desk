export type TableColumn = { name: string; type: string; isPrimaryKey: boolean; isRequired: boolean; references: string | null };
export type TableSchema = { tableName: string; columns: TableColumn[] };

const CONSTRAINT_LINE_PATTERN = /^(primary\s+key|foreign\s+key|constraint|unique|check|index|key|exclude)\b/i;
const COLUMN_TYPE_END_PATTERN = /\s+(not\s+null|null|primary\s+key|references|default|unique|check|generated|constraint|collate)\b/i;

// Splits on commas outside parentheses, so "numeric(10, 2)" stays one piece.
function splitTopLevel(text: string) {
  const pieces: string[] = [];
  let depth = 0;
  let current = "";
  for (const character of text) {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) {
      pieces.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  pieces.push(current);
  return pieces.map((piece) => piece.replace(/--[^\n]*/g, "").trim()).filter(Boolean);
}

function unquote(identifier: string) {
  return identifier.replace(/^["'`[]|["'`\]]$/g, "");
}

function parseSqlCreateTable(code: string): TableSchema | null {
  const headerMatch = /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."`[\]]+)\s*\(/i.exec(code);
  if (!headerMatch) return null;
  const bodyStart = headerMatch.index + headerMatch[0].length;
  let depth = 1;
  let bodyEnd = bodyStart;
  while (bodyEnd < code.length && depth > 0) {
    if (code[bodyEnd] === "(") depth += 1;
    if (code[bodyEnd] === ")") depth -= 1;
    bodyEnd += 1;
  }
  const definitions = splitTopLevel(code.slice(bodyStart, depth === 0 ? bodyEnd - 1 : bodyEnd));
  const primaryKeyNames = new Set<string>();
  const columns: TableColumn[] = [];
  for (const definition of definitions) {
    if (CONSTRAINT_LINE_PATTERN.test(definition)) {
      const primaryKeyMatch = /primary\s+key\s*\(([^)]*)\)/i.exec(definition);
      primaryKeyMatch?.[1]?.split(",").forEach((columnName) => primaryKeyNames.add(unquote(columnName.trim())));
      continue;
    }
    const [rawName = "", ...rest] = definition.split(/\s+/);
    const afterName = rest.join(" ");
    const typeEnd = afterName.search(COLUMN_TYPE_END_PATTERN);
    const referencesMatch = /references\s+([\w."`]+)(?:\s*\(\s*([\w"`]+)\s*\))?/i.exec(afterName);
    columns.push({
      name: unquote(rawName),
      type: (typeEnd === -1 ? afterName : afterName.slice(0, typeEnd)).trim(),
      isPrimaryKey: /primary\s+key/i.test(afterName),
      isRequired: /not\s+null/i.test(afterName) || /primary\s+key/i.test(afterName),
      references: referencesMatch
        ? `${unquote(referencesMatch[1] ?? "")}${referencesMatch[2] ? `.${unquote(referencesMatch[2])}` : ""}`
        : null,
    });
  }
  columns.forEach((column) => {
    if (primaryKeyNames.has(column.name)) {
      column.isPrimaryKey = true;
      column.isRequired = true;
    }
  });
  return columns.length > 0 ? { tableName: unquote(headerMatch[1] ?? ""), columns } : null;
}

// Drizzle: pgTable("name", { id: uuid("id").primaryKey(), title: text("title").notNull() }).
function parseDrizzleTable(code: string): TableSchema | null {
  const headerMatch = /(?:pg|mysql|sqlite)Table\(\s*["'`]([\w.]+)["'`]\s*,\s*\{/.exec(code);
  if (!headerMatch) return null;
  const columns: TableColumn[] = [];
  const columnPattern = /^\s*["'`]?(\w+)["'`]?\s*:\s*(\w+)\(([^\n]*)/gm;
  const body = code.slice(headerMatch.index + headerMatch[0].length);
  for (const columnMatch of body.matchAll(columnPattern)) {
    const chain = columnMatch[3] ?? "";
    const referencesMatch = /references\(\s*\(\)\s*=>\s*([\w.]+)/.exec(chain);
    columns.push({
      name: columnMatch[1] ?? "",
      type: columnMatch[2] ?? "",
      isPrimaryKey: chain.includes(".primaryKey("),
      isRequired: chain.includes(".notNull(") || chain.includes(".primaryKey("),
      references: referencesMatch?.[1] ?? null,
    });
  }
  return columns.length > 0 ? { tableName: headerMatch[1] ?? "", columns } : null;
}

// A table definition read well enough to draw, or null: the caller then shows the code as it is.
export function parseTableSchema(code: string): TableSchema | null {
  return parseSqlCreateTable(code) ?? parseDrizzleTable(code);
}
