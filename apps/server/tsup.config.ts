import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  clean: true,
  // shared is TypeScript source with no build of its own and is never published, so it must be inlined.
  noExternal: ["@reviewdesk/shared"],
  banner: { js: "#!/usr/bin/env node" },
});
