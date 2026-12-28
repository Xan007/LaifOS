import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    testTimeout: 30000,
    environment: "node",
    include: ["tests/**/*.test.ts", "src/routes/voice.test.ts"],
  },
});
