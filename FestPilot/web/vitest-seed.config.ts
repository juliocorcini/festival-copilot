import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: [
      "/tmp/festpilot-qa-editor/d1-guide/parity-tests/sw-prime-paths.test.ts",
    ],
  },
  resolve: {
    alias: {
      src: path.resolve(__dirname, "src"),
    },
  },
  server: {
    fs: {
      allow: [__dirname, "/tmp/festpilot-qa-editor"],
    },
  },
});
