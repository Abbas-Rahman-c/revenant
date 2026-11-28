// Records each title card in cards.html to its own clip.
// Usage (from site/, where @playwright/test is installed): node record_cards.mjs <workDir>
import { chromium } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const work = process.argv[2];
const page = pathToFileURL(join(process.cwd(), "..", "planning", "video", "cards.html")).href;
const cards = { open: 9, later: 6, build: 14, end: 7 }; // seconds each
const dir = join(work, "cards");
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
for (const [card, secs] of Object.entries(cards)) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir, size: { width: 1600, height: 900 } } });
  const p = await ctx.newPage();
  await p.goto(`${page}?card=${card}`);
  await p.waitForTimeout(secs * 1000);
  const v = p.video();
  await ctx.close();
  renameSync(await v.path(), join(dir, `${card}.webm`));
  console.log(card, "done");
}
await browser.close();
