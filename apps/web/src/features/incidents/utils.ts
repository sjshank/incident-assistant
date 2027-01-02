import {apiErrorSchema, streamEventSchema, type AnalyzeIncidentRequest, type FollowUpRequest, type StreamEvent} from "@incident-assistant/contracts";

export type RunbookSources = Extract<StreamEvent, {type: "sources"}>["sources"];

export const streamRequest = async (endpoint: string, requestParam: AnalyzeIncidentRequest | FollowUpRequest, onDelta: (text: string) => void, signal: AbortSignal, onSources?: (sources: RunbookSources) => void) => {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestParam),
    signal,
  });
  if (!response.ok || !response.body) {
    const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
    const errorMessage = error.data?.error ?? `Request failed with HTTP ${response.status}`;
    throw new Error(errorMessage);
  }
  // set up a reader to read the response body as a stream of text chunks
  // pipeThrough a TextDecoderStream to convert the response body to text
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  // what is happening here is we are reading the stream chunk by chunk and processing each line as an event
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n\n");
    buffer = lines.pop()!;
    // process each line as a separate event
    for (const message of lines) {
      if (!message.startsWith("data: ")) continue;
      const event = streamEventSchema.parse(JSON.parse(message.slice("data: ".length)));
      if (event.type === "delta") onDelta(event.text);
      if (event.type === "sources") onSources?.(event.sources);
      if (event.type === "error") throw new Error(event.error);
      if (event.type === "done") return;
    }
  }
  throw new Error("The connection closed before the answer finished");
};
