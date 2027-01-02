import {z} from "zod";

export const environments = ["local", "development", "staging", "production"] as const;

export const analyzeIncidentRequestSchema = z.object({
  description: z.string().trim().min(10, "Description must be at least 10 characters long").max(2000, "Description must be at most 2000 characters long"),
  serviceName: z.string().trim().min(3, "Service name must be at least 3 characters long").max(100, "Service name must be at most 100 characters long"),
  environment: z.enum(environments, "Invalid environment"),
});

export const apiErrorSchema = z.object({
  error: z.string(),
});

export const conversationMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1, "Content must not be empty").max(3000, "Content must be at most 3000 characters long"),
});

export const followUpRequestSchema = z.object({
  incident: analyzeIncidentRequestSchema,
  history: z.array(conversationMessageSchema).max(6),
  question: z.string().trim().min(1, "Enter a follow-up question").max(2000, "Question must be at most 2000 characters long"),
});

export type FollowUpRequest = z.infer<typeof followUpRequestSchema>;
export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

export type AnalyzeIncidentRequest = z.infer<typeof analyzeIncidentRequestSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
