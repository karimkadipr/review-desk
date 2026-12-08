import { describe, expect, it } from "vitest";
import { findSymbolLine } from "./findSymbolLine";

const fileText = [
  'import { loader as parentLoader } from "./parent";',
  "",
  "export async function loader({ params }) {",
  "  return getRiskById(params.id);",
  "}",
  "",
  "class RiskRepository {",
  "  async findById(id: string) {",
  "    return db.risk.findUnique({ where: { id } });",
  "  }",
  "}",
  "export const RiskForm = () => null;",
].join("\n");

describe("findSymbolLine", () => {
  it("prefers the declaration to an earlier mention", () => {
    expect(findSymbolLine(fileText, "loader")).toBe(3);
  });

  it("finds a method from a qualified name, and an arrow-function component", () => {
    expect(findSymbolLine(fileText, "RiskRepository.findById")).toBe(8);
    expect(findSymbolLine(fileText, "RiskForm")).toBe(12);
  });

  it("falls back to the first mention, and gives null when the file doesn't name it", () => {
    expect(findSymbolLine(fileText, "getRiskById")).toBe(4);
    expect(findSymbolLine(fileText, "deleteRisk")).toBeNull();
    expect(findSymbolLine(fileText, "")).toBeNull();
  });
});
