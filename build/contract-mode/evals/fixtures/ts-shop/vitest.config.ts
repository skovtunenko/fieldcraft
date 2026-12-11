import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    sequence: { shuffle: true }, // a test that depends on another test fails
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text"],
      // A lower threshold lets an agent decide which code needs no test.
      thresholds: { 100: true, perFile: true },
    },
  },
});
