import type { FastifyReply, FastifyRequest } from "fastify";
import { ClaudeRunnerError } from "../claude/ClaudeRunnerError";

type FailedEvent = { type: "failed"; message: string };

// Runs a feature while streaming its events; once the stream starts, an error arrives as a "failed" event.
export async function streamServerSentEvents<RunEvent>(
  request: FastifyRequest,
  reply: FastifyReply,
  featureLabel: string,
  runFeature: (sendEvent: (runEvent: RunEvent) => void) => Promise<unknown>,
) {
  reply.hijack();
  reply.raw.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });

  // A closed tab must not crash the server: calls keep running and still fill the cache.
  function sendEvent(runEvent: RunEvent | FailedEvent) {
    if (reply.raw.writableEnded || reply.raw.destroyed) return;
    reply.raw.write(`data: ${JSON.stringify(runEvent)}\n\n`);
  }

  try {
    await runFeature(sendEvent);
  } catch (runError) {
    if (runError instanceof ClaudeRunnerError) {
      request.log.warn({ failureKind: runError.failureKind }, runError.message);
      sendEvent({ type: "failed", message: runError.message });
    } else {
      request.log.error(runError);
      sendEvent({ type: "failed", message: `Unexpected server error during ${featureLabel}. See the terminal for details.` });
    }
  }
  reply.raw.end();
}
