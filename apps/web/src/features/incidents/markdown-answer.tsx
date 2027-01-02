import Markdown, {type Components} from "react-markdown";
import {Typography, Anchor} from "@mantine/core";

const components: Components = {
  a: ({href, children}) => <Anchor href={href}>{children}</Anchor>,
};

export const MarkdownAnswer = ({content}: {content: string}) => {
  return (
    <Typography>
      <Markdown components={components} disallowedElements={["img"]}>
        {content}
      </Markdown>
    </Typography>
  );
};
