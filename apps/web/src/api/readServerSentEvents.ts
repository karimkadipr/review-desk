// Reads `data:` payloads from a fetch body: EventSource can't send a POST.
export async function readServerSentEvents(
  responseBody: ReadableStream<Uint8Array>,
  onEventData: (eventData: string) => void,
) {
  const byteReader = responseBody.getReader();
  const textDecoder = new TextDecoder();
  let unfinishedText = "";

  function emitCompleteEvents() {
    const eventBlocks = unfinishedText.split("\n\n");
    unfinishedText = eventBlocks.pop() ?? "";
    eventBlocks.forEach((eventBlock) => {
      const eventData = eventBlock
        .split("\n")
        .filter((eventLine) => eventLine.startsWith("data:"))
        .map((eventLine) => eventLine.slice("data:".length).replace(/^ /, ""))
        .join("\n");
      if (eventData !== "") onEventData(eventData);
    });
  }

  for (;;) {
    const { value: byteChunk, done: isStreamDone } = await byteReader.read();
    if (isStreamDone) break;
    unfinishedText += textDecoder.decode(byteChunk, { stream: true });
    emitCompleteEvents();
  }
  unfinishedText += `${textDecoder.decode()}\n\n`;
  emitCompleteEvents();
}
