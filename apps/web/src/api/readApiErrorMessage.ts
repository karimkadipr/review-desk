import { apiErrorResponseSchema } from "@reviewdesk/shared";

export async function readApiErrorMessage(response: Response) {
  const responseBody: unknown = await response.json().catch(() => undefined);
  const parsedError = apiErrorResponseSchema.safeParse(responseBody);
  return parsedError.success ? parsedError.data.message : `The server answered ${response.status}.`;
}
