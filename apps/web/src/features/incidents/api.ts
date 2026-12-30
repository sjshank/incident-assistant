import {analyzeIncidentResponseSchema, apiErrorSchema, streamEventSchema, type AnalyzeIncidentRequest} from "@incident-assistant/contracts";

export const analyzeIncident = async (incident: AnalyzeIncidentRequest): Promise<string> => {
  const response = await fetch("/api/incidents/analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(incident),
  });
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
    const errorMessage = error.data?.error ?? `Request failed with HTTP ${response.status}`;
    throw new Error(errorMessage);
  }
  const result = analyzeIncidentResponseSchema.safeParse(await response.json());
  if (!result.success) {
    throw new Error("Unexpected response from the server");
  }
  return result.data.analysis;
};

// what this function does is it streams the analysis of an incident and calls onDelta for each chunk of text received
export const streamAnalyzeIncident = async (incident: AnalyzeIncidentRequest, onDelta: (text: string) => void, signal: AbortSignal) => {
  const response = await fetch("/api/incidents/stream-analyze", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(incident),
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
      if (event.type === "error") throw new Error(event.error);
      if (event.type === "done") return;
    }
  }
  throw new Error("The connection closed before the answer finished");
};
