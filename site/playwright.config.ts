import { defineConfig, devices } from "@playwright/test";

// Smoke test of the built site. It runs on the tiny tier (?tier=tiny), where memory is a keyword
// store and nothing large downloads, so it is quick and needs no GPU.
// BASE_URL=https://revenant-sigma-eight.vercel.app npx playwright test   runs it against the live site.
const live = process.env.BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 240_000, // headless Chromium renders the 3D lab in software, slowly
  retries: 0,
  use: { baseURL: live ?? "http://localhost:4173", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: live
    ? undefined
    : {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
