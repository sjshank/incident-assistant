// what this file does: defines the Mantine theme for the application

import {createTheme} from "@mantine/core";

// Mantine theme configuration
// This theme object can be used throughout the application to maintain consistent styling.
export const theme = createTheme({
  primaryColor: "indigo",
  primaryShade: 8,
  fontFamily: "system-ui, sans-serif",
  headings: {fontFamily: "system-ui, sans-serif", fontWeight: "600"},
  defaultRadius: "md",
  other: {
    statusColors: {
      online: "green",
      offline: "red",
      checking: "gray",
    },
  },
});
