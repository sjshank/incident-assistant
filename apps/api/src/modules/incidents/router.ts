import {analyzeIncidentRequestSchema, type AnalyzeIncidentResponse} from "@incident-assistant/contracts";
import {Router} from "express";
import {analyzeIncidentWithOllama} from "../ai/ollama.ts";

const incidentsRouter = Router();

incidentsRouter.post("/analyze", async (req, res) => {
  const parsed = analyzeIncidentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0].message});
    return;
  }
  const incident = parsed.data;
  try {
    const analysis = await analyzeIncidentWithOllama(incident);
    res.json({analysis} satisfies AnalyzeIncidentResponse);
  } catch (error) {
    console.error("Analysis failed:", error); // Log the error for debugging purposes
    res.status(502).json({error: "Could not get an answer from the model"});
  }
});

export default incidentsRouter;
