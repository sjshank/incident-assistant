import {afterEach, describe, expect, it, vi} from "vitest";
import {streamAnalyzeIncident} from "./api";

const incident = {serviceName: "payment-api", environment: "local" as const, description: "connect ECONNREFUSED 127.0.0.1:5432"};

const streamResponse = (chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)));
        controller.close();
      },
    }),
  );

const run = async (response: Response) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  const onDelta = vi.fn();
  await streamAnalyzeIncident(incident, onDelta, new AbortController().signal);
  return onDelta.mock.calls.map(([text]) => text);
};

afterEach(() => vi.unstubAllGlobals());

describe("streamAnalyzeIncident", () => {
  it("delivers deltas from events split across network chunks", async () => {
    const response = streamResponse([
      'data: {"type":"status","message":"Starting"}\n\ndata: {"type":"del',
      'ta","text":"Hello"}\n',
      '\ndata: {"type":"delta","text":" world"}\n\ndata: {"type":"done"}\n\n',
    ]);

    expect(await run(response)).toEqual(["Hello", " world"]);
  });

  it("throws the message from an error event", async () => {
    const response = streamResponse(['data: {"type":"error","error":"Model unavailable"}\n\n']);

    await expect(run(response)).rejects.toThrow("Model unavailable");
  });

  it("throws when the connection closes before done", async () => {
    const response = streamResponse(['data: {"type":"delta","text":"partial"}\n\n']);

    await expect(run(response)).rejects.toThrow("closed before the answer finished");
  });

  it("uses the API error for a rejected request", async () => {
    const response = new Response(JSON.stringify({error: "Invalid environment"}), {status: 400});

    await expect(run(response)).rejects.toThrow("Invalid environment");
  });

  it("falls back to the status when the error body is not JSON", async () => {
    const response = new Response("Bad gateway", {status: 502});

    await expect(run(response)).rejects.toThrow("Request failed with HTTP 502");
  });
});
