import type {AnalyzeIncidentRequest} from "@incident-assistant/contracts";

export type OllamaMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type OllamaChunk = {
  error?: string;
  message?: {
    content?: string;
  };
  done?: boolean;
};

export const incidentMessage = ({description, serviceName, environment}: AnalyzeIncidentRequest): OllamaMessage => ({
  role: "user",
  content: `Service: ${serviceName}\nEnvironment: ${environment}\nError:\n${description}`,
});
