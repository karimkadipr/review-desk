import { describe, expect, it } from "vitest";
import { readServerSentEvents } from "./readServerSentEvents";

function createByteStream(byteChunks: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(streamController) {
      byteChunks.forEach((byteChunk) => streamController.enqueue(byteChunk));
      streamController.close();
    },
  });
}

async function collectEventData(byteChunks: Uint8Array[]) {
  const collectedEventData: string[] = [];
  await readServerSentEvents(createByteStream(byteChunks), (eventData) => collectedEventData.push(eventData));
  return collectedEventData;
}

describe("readServerSentEvents", () => {
  it("emits each event once, even when chunks split events and multi-byte characters", async () => {
    const streamBytes = new TextEncoder().encode('data: {"reason":"café"}\n\ndata: {"second":true}\n\n');
    const splitIndexInsideAccent = streamBytes.indexOf(0xc3) + 1;
    const byteChunks = [streamBytes.slice(0, 5), streamBytes.slice(5, splitIndexInsideAccent), streamBytes.slice(splitIndexInsideAccent)];

    expect(await collectEventData(byteChunks)).toEqual(['{"reason":"café"}', '{"second":true}']);
  });

  it("emits a final event that has no trailing blank line, and ignores comments", async () => {
    const streamBytes = new TextEncoder().encode(': keep-alive\n\ndata: {"last":true}');
    expect(await collectEventData([streamBytes])).toEqual(['{"last":true}']);
  });
});
