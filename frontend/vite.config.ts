import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Vite + Vitest share this config so both dev/build and unit tests resolve identically.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node"
  }
});
