import {MantineProvider} from "@mantine/core";
import {render, screen, waitFor} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {theme} from "../../../theme";
import {streamAnalyzeIncident} from "../api";
import {IncidentAnalyzer} from "../incident-analyzer";

vi.mock("../api", () => ({streamAnalyzeIncident: vi.fn()}));

const stream = vi.mocked(streamAnalyzeIncident);

const renderAnalyzer = () =>
  render(
    <MantineProvider theme={theme} env="test">
      <IncidentAnalyzer />
    </MantineProvider>,
  );

const submitIncident = async () => {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", {name: /service name/i}), "payment-api");
  await user.type(screen.getByRole("textbox", {name: /error or log excerpt/i}), "connect ECONNREFUSED");
  await user.click(screen.getByRole("button", {name: "Analyze"}));
  return user;
};

// Sends one delta, then keeps generating until the request is aborted
const neverFinishes: typeof streamAnalyzeIncident = (_incident, onDelta, signal) => {
  onDelta("Partial answer");
  return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
};

beforeEach(() => vi.resetAllMocks());

describe("IncidentAnalyzer", () => {
  it("shows validation errors and sends nothing for an empty form", async () => {
    renderAnalyzer();

    await userEvent.click(screen.getByRole("button", {name: "Analyze"}));

    expect(await screen.findByText("Service name must be at least 3 characters long")).toBeInTheDocument();
    expect(screen.getByText("Description must be at least 10 characters long")).toBeInTheDocument();
    expect(stream).not.toHaveBeenCalled();
  });

  it("shows the streamed answer and reports completion", async () => {
    stream.mockImplementation(async (_incident, onDelta) => {
      onDelta("Hello");
      onDelta(" world");
    });
    renderAnalyzer();

    await submitIncident();

    expect(await screen.findByText("Hello world")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Analysis complete.");
    expect(screen.queryByRole("button", {name: "Stop Analysis"})).not.toBeInTheDocument();
  });

  it("keeps the partial answer when stopped, without showing an error", async () => {
    stream.mockImplementation(neverFinishes);
    renderAnalyzer();
    const user = await submitIncident();

    await user.click(await screen.findByRole("button", {name: "Stop Analysis"}));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Stopped. The answer is incomplete."));
    expect(screen.getByText("Partial answer")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an alert when the request fails", async () => {
    stream.mockRejectedValue(new Error("Model unavailable"));
    renderAnalyzer();

    await submitIncident();

    expect(await screen.findByRole("alert")).toHaveTextContent("Model unavailable");
  });

  it("cancels the request when removed from the page", async () => {
    stream.mockImplementation(neverFinishes);
    const {unmount} = renderAnalyzer();
    await submitIncident();
    await screen.findByText("Partial answer");

    unmount();

    expect(stream.mock.calls[0][2].aborted).toBe(true);
  });

  it("shows retrieved runbook sources with the analysis", async () => {
    stream.mockImplementation(async (_incident, onDelta, _signal, onSources) => {
      onSources?.([
        {
          number: 1,
          sourcePath: "runbooks/postgresql_connection_refused_runbook.md",
          title: "Runbook: PostgreSQL Connection Refused",
          section: "Root Cause Investigation",
        },
      ]);
      onDelta("Check the PostgreSQL service. [1]");
    });

    renderAnalyzer();
    await submitIncident();

    expect(await screen.findByText("Retrieved runbook sources")).toBeInTheDocument();
    expect(screen.getByText("[1] Runbook: PostgreSQL Connection Refused")).toBeInTheDocument();
    expect(screen.getByText(/Root Cause Investigation/)).toBeInTheDocument();
  });
});
