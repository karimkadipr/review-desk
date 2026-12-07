import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";
import type { ApiErrorResponse } from "@reviewdesk/shared";

// Serves the built React app; any non-API path falls back to index.html.
export async function registerWebAppRoutes(server: FastifyInstance, webAssetsPath: string) {
  await server.register(fastifyStatic, { root: webAssetsPath });

  server.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api/")) {
      return reply.code(404).send({ message: `No API route ${request.method} ${request.url}.` } satisfies ApiErrorResponse);
    }
    return reply.sendFile("index.html");
  });
}
