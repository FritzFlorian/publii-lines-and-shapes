import { defineConfig } from "@playwright/test";
import { PORT } from "./scripts/paths.ts";

const url = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  reporter: [["list"], ["html", { open: "never" }]],
  // Committed baselines, browsable per viewport; no platform suffix since every
  // run happens in the same pinned dev container.
  snapshotPathTemplate: "tests/baselines/{projectName}/{arg}{ext}",
  expect: {
    // Tolerate up to 2% anti-aliasing/subpixel/JPEG-compression noise between
    // otherwise-identical renders.
    toMatchSnapshot: { maxDiffPixelRatio: 0.02 },
  },
  use: {
    baseURL: url,
    // Failure artifacts land in test-results/ (open traces at trace.playwright.dev).
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
    { name: "tablet", use: { viewport: { width: 820, height: 1180 } } },
    { name: "desktop", use: { viewport: { width: 1920, height: 1080 } } },
    { name: "widescreen", use: { viewport: { width: 2560, height: 1440 } } },
  ],
  webServer: {
    command: "pnpm preview",
    url,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
