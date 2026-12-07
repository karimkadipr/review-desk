import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import open from "open";
import { createServer } from "./createServer";
import { parseCommandLineArguments, resolveClaudeModelName } from "./parseCommandLineArguments";
import { resolveRepositoryPath } from "./resolveRepositoryPath";

const SERVER_HOST = "127.0.0.1";
const DEFAULT_SERVER_PORT = 4317;

// The build puts the web app in dist/web next to this file; in dev (tsx src/index.ts) Vite serves it instead.
const builtWebAssetsPath = fileURLToPath(new URL("./web", import.meta.url));
const isServingBuiltWebApp = existsSync(builtWebAssetsPath);

let commandLineOptions: ReturnType<typeof parseCommandLineArguments>;
let claudeModelName: string | undefined;
try {
  commandLineOptions = parseCommandLineArguments(process.argv.slice(2));
  claudeModelName = resolveClaudeModelName(commandLineOptions.requestedModelName, process.env);
} catch (argumentError) {
  console.error((argumentError as Error).message);
  process.exit(1);
}

const repositoryPath = resolveRepositoryPath({
  repositoryPathArgument: commandLineOptions.repositoryPathArgument,
  environment: process.env,
  currentWorkingDirectory: process.cwd(),
});
const serverPort = commandLineOptions.requestedPort ?? Number(process.env.REVIEWDESK_PORT ?? DEFAULT_SERVER_PORT);

const server = await createServer({
  repositoryPath,
  logLevel: isServingBuiltWebApp ? "warn" : "info",
  webAssetsPath: isServingBuiltWebApp ? builtWebAssetsPath : undefined,
  claudeModelName,
});

try {
  await server.listen({ host: SERVER_HOST, port: serverPort });
} catch (listenError) {
  if ((listenError as NodeJS.ErrnoException).code === "EADDRINUSE") {
    console.error(`Port ${serverPort} is already in use, maybe by another Reviewdesk. Pick another with --port <number>.`);
    process.exit(1);
  }
  throw listenError;
}

const reviewdeskUrl = `http://${SERVER_HOST}:${serverPort}`;
if (isServingBuiltWebApp) {
  console.log(`Reviewdesk is reviewing ${repositoryPath}\nOpen ${reviewdeskUrl} — press Ctrl+C to stop.`);
  console.log(`Claude model: ${claudeModelName ?? "Claude Code's default (pick one with --model <name>)"}`);
  if (!commandLineOptions.isBrowserOpeningDisabled) {
    await open(reviewdeskUrl).catch(() => console.log("Couldn't open a browser; open the address above yourself."));
  }
}
