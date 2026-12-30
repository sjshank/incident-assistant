import {analyzeIncidentResponseSchema, apiErrorSchema, type AnalyzeIncidentRequest} from "@incident-assistant/contracts";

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
