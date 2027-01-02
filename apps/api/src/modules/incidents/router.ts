import {analyzeIncidentRequestSchema, followUpRequestSchema, type StreamEvent} from "@incident-assistant/contracts";
import {Router, type Response} from "express";
import {streamIncidentAnalysis, streamIncidentFollowUp} from "../ai/ollama.ts";

const incidentsRouter = Router();

// why we need this helper function: it formats and sends a stream event to the client in the correct SSE format
const sendEvent = (res: Response, event: StreamEvent) => {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
};

incidentsRouter.post("/stream-analyze", async (req, res) => {
  const parsed = analyzeIncidentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0].message});
    return;
  }

  // "close" fires if the user presses Stop or leaves the page
  // how close will be triggered when the client disconnects or presses Stop button on the client side
  const controller = new AbortController();
  res.on("close", () => {
    controller.abort();
  });
  const incident = parsed.data;
  // set up the response headers for SSE before starting the analysis
  res.writeHead(200, {
    "Content-Type": "text/event-stream", // Set the content type to SSE
    "Cache-Control": "no-cache, no-transform", // Prevent caching and transformation of the SSE stream
    Connection: "keep-alive", // Keep the connection open for streaming events
  });
  sendEvent(res, {type: "status", message: "Starting analysis..."});
  try {
    // what we are doing here is initiating the streaming analysis with the incident data and the abort signal
    const analysisStream = await streamIncidentAnalysis(incident, controller.signal, (sources) => {
      return sendEvent(res, {type: "sources", sources});
    });
    // we are now iterating over the chunks of the analysis stream and sending them to the client as SSE events
    for await (const chunk of analysisStream) {
      sendEvent(res, {type: "delta", text: chunk});
    }
    // once the stream is complete, we send a "done" event to notify the client
    sendEvent(res, {type: "done"});
  } catch (error) {
    if (controller.signal.aborted) {
      console.log("Streaming aborted by the client");
      return;
    }
    // if an error occurs during streaming, we log it and send an error event to the client
    console.error("Streaming analysis failed:", error);
    sendEvent(res, {type: "error", error: "Could not get an answer from the model"});
  }
  res.end();
});

incidentsRouter.post("/stream-follow-up", async (req, res) => {
  const parsed = followUpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0].message});
    return;
  }

  const controller = new AbortController();
  res.on("close", () => {
    controller.abort();
  });
  const requestBody = parsed.data;
  res.writeHead(200, {
    "Content-Type": "text/event-stream", // Set the content type to SSE
    "Cache-Control": "no-cache, no-transform", // Prevent caching and transformation of the SSE stream
    Connection: "keep-alive", // Keep the connection open for streaming events
  });
  sendEvent(res, {type: "status", message: "Following up..."});
  try {
    // what we are doing here is initiating the streaming analysis with the incident data and the abort signal
    const analysisStream = await streamIncidentFollowUp(requestBody, controller.signal);
    // we are now iterating over the chunks of the analysis stream and sending them to the client as SSE events
    for await (const chunk of analysisStream) {
      sendEvent(res, {type: "delta", text: chunk});
    }
    // once the stream is complete, we send a "done" event to notify the client
    sendEvent(res, {type: "done"});
  } catch (error) {
    if (controller.signal.aborted) {
      console.log("Streaming aborted by the client");
      return;
    }
    // if an error occurs during streaming, we log it and send an error event to the client
    console.error("Follow up failed:", error);
    sendEvent(res, {type: "error", error: "Could not get an answer from the model"});
  }
  res.end();
});

export default incidentsRouter;
