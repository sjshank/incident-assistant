import react from "@vitejs/plugin-react";
import {defineConfig} from "vite";

// https://vite.dev/config/
export default defineConfig({
  // development server configuration
  server: {
    port: 5173,
    strictPort: true,
    // proxy API requests to the backend server
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: "serve",
  },
  // Vite plugins configuration
  plugins: [react()],
});
