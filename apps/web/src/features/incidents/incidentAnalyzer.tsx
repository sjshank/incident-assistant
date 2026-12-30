import {analyzeIncidentRequestSchema, environments, type AnalyzeIncidentRequest} from "@incident-assistant/contracts";
import {useForm} from "react-hook-form";
import {zodResolver} from "@hookform/resolvers/zod";
import {Button, NativeSelect, Stack, Textarea, Group, TextInput, Alert, Text, Paper, Title} from "@mantine/core";
import {useEffect, useRef, useState} from "react";
import {streamAnalyzeIncident} from "./api";

type AnalysisStatus = "idle" | "waiting" | "generating" | "done" | "stopped" | "failed";
const statusMessages: Record<AnalysisStatus, string> = {
  idle: "",
  waiting: "Waiting for the model…",
  generating: "Generating…",
  done: "Analysis complete.",
  stopped: "Stopped. The answer is incomplete.",
  failed: "",
};

export const IncidentAnalyzer = () => {
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [status, setStatus] = useState<AnalysisStatus>("idle");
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

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const submitHandler = async (values: AnalyzeIncidentRequest) => {
    setAnalysisResult(null); // Reset the analysis result before starting a new analysis
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("waiting");
    try {
      await streamAnalyzeIncident(
        values,
        (delta: string) => {
          setStatus("generating");
          setAnalysisResult((prev) => (prev ?? "") + delta);
        },
        controller.signal,
      );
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
                Stop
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
          <Text style={{whiteSpace: "pre-wrap"}}>{analysisResult}</Text>
        </Paper>
      )}
    </Stack>
  );
};
