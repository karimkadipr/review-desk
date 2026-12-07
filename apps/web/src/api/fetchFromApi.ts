import type { z } from "zod";
import { readApiErrorMessage } from "./readApiErrorMessage";

export async function fetchFromApi<ResponseSchema extends z.ZodType>(
  url: string,
  responseSchema: ResponseSchema,
  requestInit?: RequestInit,
): Promise<z.infer<ResponseSchema>> {
  const response = await fetch(url, requestInit);
  if (!response.ok) {
    throw new Error(await readApiErrorMessage(response));
  }
  return responseSchema.parse(await response.json());
}
