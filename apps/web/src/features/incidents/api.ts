import {type AnalyzeIncidentRequest, type FollowUpRequest} from "@incident-assistant/contracts";
import {streamRequest, type RunbookSources} from "./utils";

// what this function does is it streams the analysis of an incident and calls onDelta for each chunk of text received
export const streamAnalyzeIncident = (incident: AnalyzeIncidentRequest, onDelta: (text: string) => void, signal: AbortSignal, onSources?: (sources: RunbookSources) => void) => {
  return streamRequest("/api/incidents/stream-analyze", incident, onDelta, signal, onSources);
};

export const streamIncidentFollowUp = (folloUpRequest: FollowUpRequest, onDelta: (text: string) => void, signal: AbortSignal) => {
  return streamRequest("/api/incidents/stream-follow-up", folloUpRequest, onDelta, signal);
};
