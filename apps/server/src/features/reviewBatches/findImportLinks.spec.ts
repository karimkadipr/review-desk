import { describe, expect, it } from "vitest";
import { findImportLinks } from "./findImportLinks";

describe("findImportLinks", () => {
  it("links relative, aliased and index imports to changed files, and ignores packages", () => {
    const importLinks = findImportLinks(
      new Map([
        [
          "web/src/teams/TeamPage.tsx",
          [
            'import { useState } from "react";',
            'import { createTeamRole } from "./api";',
            'import { RoleList } from "@/teams/roles";',
            'const lazy = import("../shared/format.js");',
          ].join("\n"),
        ],
        ["web/src/teams/api.ts", 'export * from "../shared/format";\nconst db = require("./db");'],
        ["web/src/teams/roles/index.tsx", "export function RoleList() {}"],
        ["web/src/shared/format.ts", "export const format = 1;"],
      ]),
    );

    expect(importLinks.get("web/src/teams/TeamPage.tsx")).toEqual([
      "web/src/shared/format.ts",
      "web/src/teams/api.ts",
      "web/src/teams/roles/index.tsx",
    ]);
    expect(importLinks.get("web/src/teams/api.ts")).toEqual(["web/src/shared/format.ts"]);
    expect(importLinks.has("web/src/shared/format.ts")).toBe(false);
  });

  it("reads Python's relative and absolute imports", () => {
    const importLinks = findImportLinks(
      new Map([
        ["app/teams/views.py", "from .models import Team\nfrom app.shared.auth import require_role\nfrom django.db import models"],
        ["app/teams/models.py", "class Team: pass"],
        ["app/shared/auth.py", "def require_role(): pass"],
      ]),
    );

    expect(importLinks.get("app/teams/views.py")).toEqual(["app/shared/auth.py", "app/teams/models.py"]);
  });
});
