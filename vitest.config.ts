import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["config/**/*.test.ts", "server/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
    hookTimeout: 120_000,
  },
});
