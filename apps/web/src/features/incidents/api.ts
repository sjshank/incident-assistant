import {type AnalyzeIncidentRequest, type FollowUpRequest} from "@incident-assistant/contracts";
import {streamRequest} from "./utils";

// what this function does is it streams the analysis of an incident and calls onDelta for each chunk of text received
export const streamAnalyzeIncident = (incident: AnalyzeIncidentRequest, onDelta: (text: string) => void, signal: AbortSignal) => {
  return streamRequest("/api/incidents/stream-analyze", incident, onDelta, signal);
};

export const streamIncidentFollowUp = (folloUpRequest: FollowUpRequest, onDelta: (text: string) => void, signal: AbortSignal) => {
  return streamRequest("/api/incidents/stream-follow-up", folloUpRequest, onDelta, signal);
};
