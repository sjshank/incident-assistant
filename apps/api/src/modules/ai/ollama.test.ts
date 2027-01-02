import {afterEach, describe, expect, it, vi} from "vitest";
import {streamIncidentAnalysis} from "./ollama.ts";

const incident = {serviceName: "payment-api", environment: "local" as const, description: "connect ECONNREFUSED 127.0.0.1:5432"};

vi.mock("../runbooks/search-runbooks.ts", () => ({
  searchRunbooks: vi.fn().mockResolvedValue([]),
}));

// Each string arrives as a separate network chunk
const mockOllama = (chunks: string[], status = 200) => {
  const body = new ReadableStream({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(new TextEncoder().encode(chunk)));
      controller.close();
    },
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, {status})));
};

const collect = async () => {
  const parts: string[] = [];
  for await (const part of await streamIncidentAnalysis(incident, new AbortController().signal)) {
    parts.push(part);
  }
  return parts;
};

afterEach(() => vi.unstubAllGlobals());

describe("streamIncidentAnalysis", () => {
  it("joins a line that is split across network chunks", async () => {
    mockOllama(['{"message":{"content":"Hel', 'lo"}}\n{"message":{"content":" world"}}\n', '{"done":true}\n']);
    expect(await collect()).toEqual(["Hello", " world"]);
  });

  it("throws when Ollama reports an error", async () => {
    mockOllama(['{"error":"model not found"}\n']);
    await expect(collect()).rejects.toThrow("model not found");
  });

  it("throws when the stream ends before done", async () => {
    mockOllama(['{"message":{"content":"partial"}}\n']);
    await expect(collect()).rejects.toThrow("ended before completion");
  });

  it("throws on an HTTP error", async () => {
    mockOllama([""], 500);
    await expect(collect()).rejects.toThrow("Failed to analyze incident");
  });
});
