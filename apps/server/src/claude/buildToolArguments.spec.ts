import { describe, expect, it } from "vitest";
import { buildToolArguments } from "./buildToolArguments";

describe("buildToolArguments", () => {
  it("gives no tools by default", () => {
    expect(buildToolArguments(undefined)).toEqual(["--tools", ""]);
  });

  it("gives only read and search tools, denies secret files, refuses anything else, and caps the cost", () => {
    const toolArguments = buildToolArguments({ maximumCostUsd: 3 });
    const valueAfter = (option: string) => toolArguments[toolArguments.indexOf(option) + 1];
    expect(valueAfter("--tools")).toBe("Read,Grep,Glob");
    expect(valueAfter("--allowedTools")).toBe("Read,Grep,Glob");
    expect(valueAfter("--disallowedTools")).toContain("Read(**/.env*)");
    expect(valueAfter("--permission-mode")).toBe("dontAsk");
    expect(valueAfter("--max-budget-usd")).toBe("3");
  });
});
