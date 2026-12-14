import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Vite + Vitest share this config so both dev/build and unit tests resolve identically.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: false
      }
    }
  },
  preview: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: false
      }
    }
  },
  test: {
    environment: "node"
  }
});
