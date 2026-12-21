import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "workspace.spec.ts",
  webServer: { command: "npm run preview", url: "http://127.0.0.1:4173" },
});
