import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "../createServer";

describe("built web app routes", () => {
  let webAssetsPath: string;

  beforeEach(async () => {
    webAssetsPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-web-"));
    await writeFile(path.join(webAssetsPath, "index.html"), "<!doctype html><title>Reviewdesk</title>");
    await writeFile(path.join(webAssetsPath, "app.js"), "console.log('app');");
  });

  afterEach(async () => {
    await rm(webAssetsPath, { recursive: true, force: true });
  });

  it("serves the app, its assets, and index.html for unknown pages but not unknown API routes", async () => {
    const server = await createServer({ repositoryPath: tmpdir(), logLevel: "silent", webAssetsPath });

    const rootResponse = await server.inject({ method: "GET", url: "/" });
    const assetResponse = await server.inject({ method: "GET", url: "/app.js" });
    const unknownPageResponse = await server.inject({ method: "GET", url: "/some/page" });
    const unknownApiResponse = await server.inject({ method: "GET", url: "/api/nothing-here" });
    const healthResponse = await server.inject({ method: "GET", url: "/api/health" });

    expect(rootResponse.body).toContain("<title>Reviewdesk</title>");
    expect(assetResponse.body).toBe("console.log('app');");
    expect(unknownPageResponse.body).toContain("<title>Reviewdesk</title>");
    expect(unknownApiResponse.statusCode).toBe(404);
    expect(unknownApiResponse.json().message).toContain("No API route");
    expect(healthResponse.json().isOk).toBe(true);
  });
});
