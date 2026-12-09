import { describe, expect, it } from "vitest";
import { checkReviewBatches } from "./runReviewBatches";

describe("checkReviewBatches", () => {
  it("quotes the requests a batch names, once each, and ignores ids that weren't given", () => {
    const request = { text: "Add team roles", timestamp: "2026-12-01T10:00:00Z", sessionTitle: null };
    const { sections } = checkReviewBatches(
      {
        sections: [
          {
            title: "Team section",
            batches: [{ title: "Create a role", summary: "", requestIds: ["R1", " r1", "R7"], files: [{ path: "a.ts", role: "" }] }],
          },
        ],
      },
      ["a.ts"],
      new Map([["R1", request]]),
    );

    expect(sections[0]?.batches[0]?.requests).toEqual([request]);
  });

  it("puts sections and batches in the order they were asked for, Housekeeping last, and keeps each batch's file order", () => {
    const request = (requestId: string, timestamp: string) => [requestId, { text: requestId, timestamp, sessionTitle: null }] as const;
    const batch = (title: string, requestIds: string[], paths: string[]) => ({ title, summary: "", requestIds, files: paths.map((path) => ({ path, role: "" })) });
    const { sections } = checkReviewBatches(
      {
        sections: [
          { title: "Housekeeping", batches: [batch("Lockfile", [], ["lock.json"])] },
          { title: "Billing", batches: [batch("Invoices", ["R3"], ["invoice.ts"])] },
          { title: "Docs", batches: [batch("Readme", [], ["README.md"])] },
          {
            title: "Team section",
            batches: [batch("Delete a role", ["R2"], ["page.tsx", "route.ts", "delete.ts"]), batch("Create a role", ["R1"], ["form.tsx", "create.ts"])],
          },
        ],
      },
      ["lock.json", "invoice.ts", "README.md", "page.tsx", "route.ts", "delete.ts", "form.tsx", "create.ts"],
      new Map([request("R1", "2026-12-01T09:00:00Z"), request("R2", "2026-12-01T10:00:00Z"), request("R3", "2026-12-01T11:00:00Z")]),
    );

    expect(sections.map((section) => [section.id, section.title])).toEqual([
      ["s1", "Team section"],
      ["s2", "Billing"],
      ["s3", "Docs"],
      ["s4", "Housekeeping"],
    ]);
    expect(sections[0]?.batches.map((batchView) => [batchView.id, batchView.title])).toEqual([
      ["s1-b1", "Create a role"],
      ["s1-b2", "Delete a role"],
    ]);
    expect(sections[0]?.batches[1]?.files.map((batchFile) => batchFile.path)).toEqual(["page.tsx", "route.ts", "delete.ts"]);
  });
});
