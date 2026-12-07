import { describe, expect, it } from "vitest";
import { extractJsonFromText } from "./extractJsonFromText";

describe("extractJsonFromText", () => {
  it.each([
    ['{"score": 7}', { score: 7 }],
    ['```json\n{"score": 7}\n```', { score: 7 }],
    ['Here is the result:\n{"score": 7}\nHope that helps.', { score: 7 }],
  ])("parses %j", (answerText, expectedJson) => {
    expect(extractJsonFromText(answerText)).toEqual(expectedJson);
  });

  it("throws when there is no JSON at all", () => {
    expect(() => extractJsonFromText("no json here")).toThrow("no parseable JSON");
  });
});
