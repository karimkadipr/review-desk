import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "@reviewdesk/shared";
import { createServer } from "./createServer";

describe("GET /api/health", () => {
  it("reports the repository the server was started in", async () => {
    const server = await createServer({ repositoryPath: "/some/repo", logLevel: "silent" });

    const response = await server.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json())).toEqual({
      isOk: true,
      repositoryPath: "/some/repo",
      serverVersion: "0.0.0",
    });
  });
});
