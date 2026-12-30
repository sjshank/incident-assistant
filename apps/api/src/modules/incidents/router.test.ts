import {once} from "node:events";
import type {Server} from "node:http";
import type {AddressInfo} from "node:net";
import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from "vitest";
import {app} from "../../app.ts";
import {streamIncidentAnalysis} from "../ai/ollama.ts";

vi.mock("../ai/ollama.ts", () => ({streamIncidentAnalysis: vi.fn()}));

const incident = {serviceName: "payment-api", environment: "local", description: "connect ECONNREFUSED 127.0.0.1:5432"};
const model = vi.mocked(streamIncidentAnalysis);

let server: Server;
let url: string;

beforeAll(async () => {
  server = app.listen(0, "localhost");
  await once(server, "listening");
  url = `http://localhost:${(server.address() as AddressInfo).port}/api/incidents/stream-analyze`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const post = (body: string, signal?: AbortSignal) => fetch(url, {method: "POST", headers: {"Content-Type": "application/json"}, body, signal});

const readEvents = async (response: Response) =>
  (await response.text())
    .split("\n\n")
    .filter(Boolean)
    .map((message) => JSON.parse(message.slice("data: ".length)));

describe("POST /api/incidents/stream-analyze", () => {
  it("rejects invalid input without calling the model", async () => {
    const response = await post(JSON.stringify({...incident, description: "short"}));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({error: "Description must be at least 10 characters long"});
    expect(model).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON without exposing details", async () => {
    const response = await post("{");

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({error: "Invalid request"});
  });

  it("streams status, delta and done events", async () => {
    model.mockImplementation(async function* () {
      yield "Hello";
      yield " world";
    });

    const response = await post(JSON.stringify(incident));

    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(await readEvents(response)).toEqual([
      {type: "status", message: "Starting analysis..."},
      {type: "delta", text: "Hello"},
      {type: "delta", text: " world"},
      {type: "done"},
    ]);
  });

  it("sends a safe error event when the model fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    model.mockImplementation(async function* () {
      throw new Error("internal detail");
    });

    const events = await readEvents(await post(JSON.stringify(incident)));

    expect(events.at(-1)).toEqual({type: "error", error: "Could not get an answer from the model"});
  });

  it("cancels the model request when the client disconnects", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    let modelSignal: AbortSignal | undefined;
    model.mockImplementation(async function* (_incident, signal) {
      modelSignal = signal;
      yield "first";
      // Stay busy, like a model that is still generating
      await new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    });
    const client = new AbortController();
    const response = await post(JSON.stringify(incident), client.signal);
    await response.body!.getReader().read();
    await vi.waitFor(() => expect(modelSignal).toBeDefined());
    expect(modelSignal!.aborted).toBe(false);

    client.abort();

    await vi.waitFor(() => expect(modelSignal!.aborted).toBe(true));
  });
});
