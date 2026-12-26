import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      allow: ["/tmp/festpilot-qa-editor"],
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["src/tests/setup.ts"],
    include: [
      "/tmp/festpilot-qa-editor/d1-guide/parity-tests/tab-leader-gaps.test.ts",
    ],
  },
});
