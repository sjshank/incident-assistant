import {analyzeIncidentRequestSchema, environments, followUpRequestSchema, type AnalyzeIncidentRequest, type ConversationMessage, type FollowUpRequest} from "@incident-assistant/contracts";
import {useForm} from "react-hook-form";
import {zodResolver} from "@hookform/resolvers/zod";
import {Button, NativeSelect, Stack, Textarea, Group, TextInput, Alert, Text, Paper, Title} from "@mantine/core";
import {useEffect, useRef, useState} from "react";
import {streamAnalyzeIncident, streamIncidentFollowUp} from "./api";
import {MarkdownAnswer} from "./markdown-answer";
import {AnalysisActions} from "./analysis-actions";
import {buildReport, reportFileName} from "./report";
import type {RunbookSources} from "./utils";

type AnalysisStatus = "idle" | "waiting" | "generating" | "done" | "stopped" | "failed";
const statusMessages: Record<AnalysisStatus, string> = {
  idle: "",
  waiting: "Waiting for the model…",
  generating: "Generating…",
  done: "Analysis complete.",
  stopped: "Stopped. The answer is incomplete.",
  failed: "",
};
type FollowUpFormValues = Pick<FollowUpRequest, "question">;

export const IncidentAnalyzer = () => {
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [report, setReport] = useState<AnalyzeIncidentRequest | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>("idle");
  const [showFollowUp, setFollowUp] = useState<boolean>(false);
  const [conversationMessages, setConversationMessages] = useState<ConversationMessage[]>([]);
  const [followUpAnswer, setFollowUpAnswer] = useState<string | null>(null);
  const [runbookSources, setRunbookSources] = useState<RunbookSources>([]);
  // what pick does is it creates a new schema that only includes the question field from the followUpRequestSchema
  const followUpFormSchema = followUpRequestSchema.pick({question: true});
  const controllerRef = useRef<AbortController | null>(null);
  const {
    formState: {errors, isSubmitting},
    handleSubmit,
    register,
    setError,
  } = useForm<AnalyzeIncidentRequest>({
    resolver: zodResolver(analyzeIncidentRequestSchema),
    defaultValues: {
      // You can set default values for the form fields here
      description: "",
      environment: "local",
      serviceName: "",
    },
  });

  const {
    handleSubmit: handleFollowUpSubmit,
    formState: {isSubmitting: isFollowUpSubmitting, errors: followUpErrors},
    reset: resetFollowUpForm,
    register: registerFollowUp,
    getValues: getFollowUpValues,
  } = useForm<FollowUpFormValues>({
    resolver: zodResolver(followUpFormSchema),
    defaultValues: {
      question: "",
    },
  });

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const submitHandler = async (values: AnalyzeIncidentRequest) => {
    setRunbookSources([]); // Reset the runbook sources before starting a new analysis
    setConversationMessages([]); // Reset the conversation messages before starting a new analysis
    setFollowUpAnswer(""); // Reset the follow-up answer before starting a new analysis
    setFollowUp(false); // Hide the follow-up section when starting a new analysis
    setAnalysisResult(null); // Reset the analysis result before starting a new analysis
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("waiting");
    // when starting a new analysis, reset the report state
    setReport(values);
    try {
      let completeAnswer = "";
      await streamAnalyzeIncident(
        values,
        (delta: string) => {
          completeAnswer += delta;
          setStatus("generating");
          setAnalysisResult((prev) => (prev ?? "") + delta);
        },
        controller.signal,
        (sources: RunbookSources) => {
          setRunbookSources(sources);
        },
      );
      // what we are doing here is if the complete answer is not empty, we are adding it to the conversation messages as an assistant message
      // why we used assistant role is because the assistant is the one who is generating the answer to the incident analysis
      if (completeAnswer.trim().length > 0) {
        setConversationMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: completeAnswer.trim().slice(0, 3000),
          },
        ]);
      }
      setStatus("done");
    } catch (error) {
      if (controller.signal.aborted) {
        setStatus("stopped");
        return;
      }
      setStatus("failed");
      setError("root", {message: error instanceof Error ? error.message : "Something went wrong"});
    }
  };

  const submitFollowUpHandler = async (values: FollowUpFormValues) => {
    if (!report) {
      setError("root", {message: "No incident report available for follow-up."});
      return;
    }
    let followUpCompleteAnswer = "";
    const controller = new AbortController();
    controllerRef.current = controller;
    setFollowUpAnswer(""); // Reset the follow-up answer before starting a new follow-up
    setStatus("waiting");
    try {
      await streamIncidentFollowUp(
        {
          incident: report,
          history: conversationMessages.slice(-6), // Send the last 6 messages for context
          question: values.question,
        },
        (delta: string) => {
          followUpCompleteAnswer += delta;
          setFollowUpAnswer((prev) => (prev ?? "") + delta);
          setStatus("generating");
        },
        controller.signal,
      );
      const updatedConversationMessages: ConversationMessage[] = [
        ...conversationMessages,
        {
          role: "user",
          content: values.question.trim().slice(0, 3000),
        } as ConversationMessage,
        {
          role: "assistant",
          content: followUpCompleteAnswer.trim().slice(0, 3000),
        } as ConversationMessage,
      ].slice(-6);
      setConversationMessages(updatedConversationMessages); // Keep only the last 6 messages in the conversation history
      setFollowUpAnswer(""); // Reset the active question after follow-up is complete
      resetFollowUpForm();
      setStatus("done");
    } catch (error) {
      if (controller.signal.aborted) {
        setStatus("stopped");
        return;
      }
      setStatus("failed");
      setError("root", {message: error instanceof Error ? error.message : "Something went wrong"});
    }
  };

  const stopAnalysis = () => {
    controllerRef.current?.abort();
  };

  const handleShowFolloUp = () => {
    setFollowUp(!showFollowUp);
  };

  return (
    <Stack>
      <form onSubmit={(event) => void handleSubmit(submitHandler)(event)}>
        <Stack>
          <TextInput label="Service Name" withAsterisk {...register("serviceName")} error={errors.serviceName?.message} />

          <NativeSelect label="Environment" {...register("environment")} error={errors.environment?.message} data={[...environments]} />

          <Textarea label="Error or log excerpt" withAsterisk {...register("description")} error={errors.description?.message} minRows={6} autosize description="Remove passwords, tokens and customer data before submitting." />

          <Group>
            <Button type="submit" loading={isSubmitting}>
              Analyze
            </Button>
            {isSubmitting && (
              <Button type="button" variant="default" onClick={stopAnalysis}>
                Stop Analysis
              </Button>
            )}
          </Group>
        </Stack>
      </form>
      {errors.root && (
        <Alert color="red" title="Analysis failed">
          {errors.root.message}
        </Alert>
      )}
      <Text role="status" c="dimmed">
        {statusMessages[status]}
      </Text>
      {analysisResult && (
        <Paper withBorder p="md">
          <Title order={2} size="h3" mb="sm">
            Analysis
          </Title>
          <MarkdownAnswer content={analysisResult} />
          {runbookSources.length > 0 && (
            <Stack mt="md">
              <Text fw={600}>Retrieved runbook sources</Text>
              {runbookSources.map((source) => (
                <Paper key={source.number} withBorder p="sm">
                  <Text fw={600}>
                    [{source.number}] {source.title}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {source.section ?? "Overview"} · {source.sourcePath}
                  </Text>
                </Paper>
              ))}
            </Stack>
          )}
          {report && !isSubmitting && (
            // Show analysis actions (copy and download) only when the report exists and analysis is not in progress
            <AnalysisActions
              fileName={reportFileName(report.serviceName)}
              report={buildReport({
                incident: {
                  serviceName: report.serviceName,
                  environment: report.environment,
                },
                analysis: analysisResult,
                isComplete: status === "done",
              })}
              handleShowFolloUp={handleShowFolloUp}
            />
          )}
          {showFollowUp && (
            <Stack mt="md">
              {conversationMessages.map((message, index) => (
                <Paper key={`${message.role}-${index}`} withBorder p="sm">
                  <Text fw={600}>{message.role === "user" ? "You" : "Assistant"}</Text>
                  <MarkdownAnswer content={message.content} />
                </Paper>
              ))}
              {isFollowUpSubmitting && (
                <Button type="button" variant="outline" onClick={stopAnalysis}>
                  Stop Follow-up
                </Button>
              )}

              {getFollowUpValues("question") && (
                <>
                  <Paper withBorder p="sm">
                    <Text fw={600}>You</Text>
                    <Text>{getFollowUpValues("question")}</Text>
                  </Paper>
                  {followUpAnswer && (
                    <Paper withBorder p="sm">
                      <Text fw={600}>Assistant</Text>
                      <MarkdownAnswer content={followUpAnswer} />
                    </Paper>
                  )}
                </>
              )}

              <form onSubmit={(event) => void handleFollowUpSubmit(submitFollowUpHandler)(event)}>
                <Stack>
                  <Textarea label="Ask a follow-up question" {...registerFollowUp("question")} error={followUpErrors.question?.message} maxLength={2000} disabled={isFollowUpSubmitting} />
                  <Group>
                    <Button type="submit" loading={isFollowUpSubmitting} disabled={isFollowUpSubmitting || !report}>
                      Send follow-up
                    </Button>
                  </Group>
                </Stack>
              </form>
            </Stack>
          )}
        </Paper>
      )}
    </Stack>
  );
};
