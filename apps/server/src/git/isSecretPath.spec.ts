import { describe, expect, it } from "vitest";
import { isSecretPath } from "./isSecretPath";

describe("isSecretPath", () => {
  it.each([".env", ".env.local", "apps/api/.env.production", "certs/server.pem", "config/Private.KEY", "~/.ssh/id_rsa.pub"])(
    "excludes %s",
    (filePath) => {
      expect(isSecretPath(filePath)).toBe(true);
    },
  );

  it.each(["src/env.ts", "src/keyboard.ts", "docs/environment.md", "src/apiKeys.ts"])("keeps %s", (filePath) => {
    expect(isSecretPath(filePath)).toBe(false);
  });
});
