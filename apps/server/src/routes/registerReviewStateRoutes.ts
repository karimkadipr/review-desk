import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  fileReviewUpdateSchema,
  itemReviewUpdateSchema,
  knownLearnTopicUpdateSchema,
  learnSkillLevelUpdateSchema,
  type ApiErrorResponse,
  type ReviewState,
} from "@reviewdesk/shared";
import type { ReviewStateStore } from "../reviewState/createReviewStateStore";

type RegisterReviewStateRoutesOptions = {
  reviewStateStore: ReviewStateStore;
};

function parseRequestBody<BodySchema extends z.ZodType>(bodySchema: BodySchema, requestBody: unknown, reply: FastifyReply) {
  const parsedBody = bodySchema.safeParse(requestBody);
  if (parsedBody.success) return parsedBody.data;
  void reply.code(400).send({ message: z.prettifyError(parsedBody.error) } satisfies ApiErrorResponse);
  return undefined;
}

export function registerReviewStateRoutes(server: FastifyInstance, { reviewStateStore }: RegisterReviewStateRoutesOptions) {
  server.get("/api/review-state", async (): Promise<ReviewState> => reviewStateStore.readReviewState());

  server.put("/api/review-state/file", async (request, reply) => {
    const fileReviewUpdate = parseRequestBody(fileReviewUpdateSchema, request.body, reply);
    return fileReviewUpdate ? reviewStateStore.updateFileReview(fileReviewUpdate) : reply;
  });

  server.put("/api/review-state/item", async (request, reply) => {
    const itemReviewUpdate = parseRequestBody(itemReviewUpdateSchema, request.body, reply);
    return itemReviewUpdate ? reviewStateStore.updateItemReview(itemReviewUpdate) : reply;
  });

  server.put("/api/review-state/learn-skill-level", async (request, reply) => {
    const learnSkillLevelUpdate = parseRequestBody(learnSkillLevelUpdateSchema, request.body, reply);
    return learnSkillLevelUpdate ? reviewStateStore.updateLearnSkillLevel(learnSkillLevelUpdate.learnSkillLevel) : reply;
  });

  server.put("/api/review-state/known-learn-topic", async (request, reply) => {
    const knownLearnTopicUpdate = parseRequestBody(knownLearnTopicUpdateSchema, request.body, reply);
    return knownLearnTopicUpdate ? reviewStateStore.updateKnownLearnTopic(knownLearnTopicUpdate) : reply;
  });
}
