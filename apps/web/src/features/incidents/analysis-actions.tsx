import {CopyButton, Group, Button} from "@mantine/core";

// Utility function to download a markdown file with the given content.
const download = (fileName: string, content: string) => {
  // Create a downloadable markdown file with the given content and trigger the download.
  const blob = new Blob([content], {type: "text/markdown"});
  // Create a URL for the blob and trigger the download.
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
};

// Component that provides actions for analyzing incidents, including copying the analysis and downloading it as a markdown file.
// sample usage: <AnalysisActions fileName="report.md" report="# Incident Analysis" />
export const AnalysisActions = ({fileName, report, handleShowFolloUp}: {fileName: string; report: string; handleShowFolloUp: () => void}) => {
  return (
    <Group mt="md">
      {/* Copy and download actions for the incident analysis */}
      <CopyButton value={report}>
        {({copied, copy}) => (
          <Button variant="default" onClick={copy}>
            {copied ? "Copied" : "Copy analysis"}
          </Button>
        )}
      </CopyButton>
      <Button variant="default" onClick={() => download(fileName, report)}>
        Download .md
      </Button>
      <Button variant="outline" onClick={handleShowFolloUp}>
        Follow-Up Query
      </Button>
    </Group>
  );
};
