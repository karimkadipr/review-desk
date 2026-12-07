import { readApiErrorMessage } from "./readApiErrorMessage";
import { readServerSentEvents } from "./readServerSentEvents";

// POSTs to a streaming endpoint and hands each event's data to onEventData until the stream ends.
export async function postAndReadServerSentEvents(url: string, onEventData: (eventData: string) => void) {
  const response = await fetch(url, { method: "POST" });
  if (!response.ok || !response.body) {
    throw new Error(await readApiErrorMessage(response));
  }
  await readServerSentEvents(response.body, onEventData);
}
