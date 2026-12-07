import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const SERVER_URL = `http://127.0.0.1:${process.env.REVIEWDESK_PORT ?? 4317}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The server serves the built app from dist/web next to its own bundle; build the server first (tsup cleans dist).
  build: {
    outDir: "../server/dist/web",
    emptyOutDir: true,
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": SERVER_URL },
  },
});
