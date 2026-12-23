import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: { baseURL: "http://127.0.0.1:4173", reducedMotion: "reduce" },
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1",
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
