import {analyzeIncidentRequestSchema, environments, type AnalyzeIncidentRequest} from "@incident-assistant/contracts";
import {useForm} from "react-hook-form";
import {zodResolver} from "@hookform/resolvers/zod";
import {Button, NativeSelect, Stack, Textarea, TextInput, Alert, Text, Paper, Title} from "@mantine/core";
import {useState} from "react";
import {analyzeIncident} from "./api";

export const IncidentAnalyzer = () => {
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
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

  const submitHandler = async (values: AnalyzeIncidentRequest) => {
    setAnalysisResult(null); // Reset the analysis result before starting a new analysis
    try {
      const result = await analyzeIncident(values);
      setAnalysisResult(result);
    } catch (error) {
      setError("root", {message: error instanceof Error ? error.message : "Something went wrong"});
    }
  };
  return (
    <Stack>
      <form onSubmit={handleSubmit(submitHandler)}>
        <Stack>
          <TextInput label="Service Name" withAsterisk {...register("serviceName")} error={errors.serviceName?.message} />

          <NativeSelect label="Environment" {...register("environment")} error={errors.environment?.message} data={[...environments]} />

          <Textarea label="Error or log excerpt" withAsterisk {...register("description")} error={errors.description?.message} minRows={6} autosize description="Remove passwords, tokens and customer data before submitting." />

          <Button type="submit" loading={isSubmitting}>
            Analyze
          </Button>
        </Stack>
      </form>
      {errors.root && (
        <Alert color="red" title="Analysis failed">
          {errors.root.message}
        </Alert>
      )}
      <div aria-live="polite">{isSubmitting && <Text c="dimmed">Analyzing… this can take a while.</Text>}</div>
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
