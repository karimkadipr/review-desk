import { describe, expect, it } from "vitest";
import { parseTableSchema } from "./parseTableSchema";

describe("parseTableSchema", () => {
  it("reads a SQL table with types that hold commas, references and a table-level primary key", () => {
    const tableSchema = parseTableSchema(`CREATE TABLE IF NOT EXISTS "risk_assessments" (
  id uuid,
  site_id uuid NOT NULL REFERENCES sites(id),
  score numeric(5, 2) DEFAULT 0, -- out of 100
  notes text,
  PRIMARY KEY (id)
);`);
    expect(tableSchema).toEqual({
      tableName: "risk_assessments",
      columns: [
        { name: "id", type: "uuid", isPrimaryKey: true, isRequired: true, references: null },
        { name: "site_id", type: "uuid", isPrimaryKey: false, isRequired: true, references: "sites.id" },
        { name: "score", type: "numeric(5, 2)", isPrimaryKey: false, isRequired: false, references: null },
        { name: "notes", type: "text", isPrimaryKey: false, isRequired: false, references: null },
      ],
    });
  });

  it("reads a Drizzle table", () => {
    const tableSchema = parseTableSchema(`export const sites = pgTable("sites", {
  id: uuid("id").primaryKey(),
  ownerId: uuid("owner_id").notNull().references(() => users.id),
  name: text("name"),
});`);
    expect(tableSchema?.tableName).toBe("sites");
    expect(tableSchema?.columns.map((column) => [column.name, column.type, column.isPrimaryKey, column.references])).toEqual([
      ["id", "uuid", true, null],
      ["ownerId", "uuid", false, "users.id"],
      ["name", "text", false, null],
    ]);
  });

  it("gives up on anything else", () => {
    expect(parseTableSchema("SELECT * FROM sites")).toBeNull();
  });
});
