import {MantineProvider} from "@mantine/core";
import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {MarkdownAnswer} from "../markdown-answer";

const renderAnswer = (content: string) =>
  render(
    <MantineProvider env="test">
      <MarkdownAnswer content={content} />
    </MantineProvider>,
  );

describe("MarkdownAnswer", () => {
  it("renders headings", () => {
    renderAnswer("### Summary\n\nDatabase is down");
    expect(screen.getByRole("heading", {name: "Summary"})).toBeInTheDocument();
  });

  it("creates no images from model output", () => {
    const {container} = renderAnswer('![x](https://example.com/leak.png) <img src="y">');
    expect(container.querySelector("img")).not.toBeInTheDocument();
  });
});
