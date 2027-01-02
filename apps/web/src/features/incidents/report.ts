type buildReportProps = {
  incident: {
    serviceName: string;
    environment: string;
  };
  isComplete: boolean;
  analysis: string;
};

// Builds a markdown-formatted incident report based on the provided incident details, analysis, and completeness status.
// sample usage: buildReport({incident: {serviceName: "My Service", environment: "production"}, analysis: "Root cause analysis", isComplete: true})
export const buildReport = ({incident, analysis, isComplete}: buildReportProps) => {
  // what we are doing here is building an array of sections for the incident report, including service name, environment, AI-generated hypothesis, completeness status, and analysis.
  const sections = [`## Incident analysis: ${incident.serviceName}`, `**Environment:** ${incident.environment}`, "> AI-generated hypothesis. Verify before taking action.", isComplete ? "" : "> **Incomplete:** generation did not finish.", analysis];

  // join all non-empty sections with double newlines to form the final report string
  return `${sections.filter(Boolean).join("\n\n")}\n`;
};

// sample usage: reportFileName("My Service") => "incident-report-my-service.md"
export const reportFileName = (serviceName: string) => `incident-report-${serviceName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
