import {z} from "zod";

export const environments = ["local", "development", "staging", "production"] as const;

export const analyzeIncidentRequestSchema = z.object({
  description: z.string().trim().min(10, "Description must be at least 10 characters long").max(2000, "Description must be at most 2000 characters long"),
  serviceName: z.string().trim().min(3, "Service name must be at least 3 characters long").max(100, "Service name must be at most 100 characters long"),
  environment: z.enum(environments, "Invalid environment"),
});

export const analyzeIncidentResponseSchema = z.object({
  analysis: z.string(),
});

export const apiErrorSchema = z.object({
  error: z.string(),
});

export type AnalyzeIncidentRequest = z.infer<typeof analyzeIncidentRequestSchema>;
export type AnalyzeIncidentResponse = z.infer<typeof analyzeIncidentResponseSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
