import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: { baseURL: "http://127.0.0.1:4173", contextOptions: { reducedMotion: "reduce" } },
  webServer: {
    command: "python3 tools/serve.py 4173",
    url: "http://127.0.0.1:4173",
    stderr: "ignore"
  },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1366, height: 768 } } },
    { name: "mobile", use: {
      browserName: "webkit", isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }
    } }
  ]
});
