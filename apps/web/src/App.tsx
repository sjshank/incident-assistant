import {Container, Stack, Title, useMantineTheme, Text, Badge} from "@mantine/core";
import {useEffect, useState} from "react";
import {IncidentAnalyzer} from "./features/incidents/incident-analyzer";

type ApiStatus = "online" | "offline" | "checking";

function App() {
  const theme = useMantineTheme();
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", {signal: controller.signal})
      .then((res) => (res.ok ? setApiStatus("online") : setApiStatus("offline")))
      .catch(() => setApiStatus("offline"));

    return () => controller.abort();
  }, []);

  return (
    <Container component="main" size="sm" py="xl">
      <Stack>
        <Title order={1}>Incident Response Assistant</Title>
        <Text c="dimmed">Paste an error to get possible causes and suggested checks.</Text>
        <Badge variant="light" w="fit-content" color={theme.other.statusColors[apiStatus]}>
          API {apiStatus}
        </Badge>

        <IncidentAnalyzer />
      </Stack>
    </Container>
  );
}

export default App;
