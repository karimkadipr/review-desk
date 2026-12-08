import { TableIcon } from "../ui/icons";
import type { TableSchema } from "./parseTableSchema";

// A table drawn like a box in an entity diagram: its name, then one row per column with key and link markers.
export function SchemaCard({ tableSchema }: { tableSchema: TableSchema }) {
  return (
    <div className="inline-block min-w-[260px] max-w-full overflow-hidden rounded-md border border-[#f0883e]/50 align-top">
      <p className="flex items-center gap-1.5 border-b border-[#f0883e]/40 bg-[#f0883e]/15 px-3 py-1.5 font-mono text-sm font-semibold text-[#ffa657]">
        <TableIcon size={14} />
        {tableSchema.tableName}
      </p>
      <table className="w-full font-mono text-xs">
        <tbody>
          {tableSchema.columns.map((column) => (
            <tr key={column.name} className="border-b border-border-muted last:border-b-0">
              <td className="w-6 py-1 pl-2 text-center">
                {column.isPrimaryKey ? (
                  <span className="text-[#e3b341]" title="Primary key">
                    PK
                  </span>
                ) : column.references ? (
                  <span className="text-accent-fg" title={`Links to ${column.references}`}>
                    FK
                  </span>
                ) : null}
              </td>
              <td className="px-2 py-1 text-gray-100">
                {column.name}
                {column.isRequired && !column.isPrimaryKey && <span className="text-danger-fg" title="Required">*</span>}
              </td>
              <td className="px-2 py-1 text-fg-muted">{column.type}</td>
              <td className="py-1 pr-2 text-right text-accent-fg">{column.references && `→ ${column.references}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
