// Records the demo video scenes from the live site in a visible Chromium window.
// Each scene is a separate run: node record.mjs <scene> <workDir>
//   warm   load all five parts once so later scenes run from storage (no recording)
//   wake   gate, assembly, stitch all five, throw the switch, it wakes, talk by mic, open its eyes
//   memory come back later: wake from storage, ask what it remembers
//   tiny   a weak device: the brain cannot load, the creature still wakes
// Picture comes from a real-time ffmpeg screen capture of the window (Playwright's own recorder drops
// frames while the GPU is busy); sound comes from the page itself (every AudioContext is tapped and
// recorded), saved with its start time so the edit can line it up with the picture.

import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";

const [scene, work] = process.argv.slice(2);
const SITE = process.env.SITE ?? "https://revenant-sigma-eight.vercel.app";
const W = 1536; // fills the 1536 x 1024 screen's width in kiosk mode; 16:9 frame
const H = 864;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const outDir = join(work, scene);
mkdirSync(outDir, { recursive: true });

const ctx = await chromium.launchPersistentContext(join(work, "profile"), {
  headless: false,
  viewport: null,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${join(work, "fakemic.wav")}%noloop`,
    `--use-file-for-fake-video-capture=${join(work, "fakecam.y4m")}`,
    "--autoplay-policy=no-user-gesture-required",
    // the page area is exactly W x H at the screen's left edge, under the toolbar (borders pushed off-screen)
    "--window-position=-8,0",
    `--window-size=${W + 16},${H + 95}`,
    "--enable-features=Vulkan",
  ],
});
let videoStart = Date.now();
let grab = null;

/** Starts capturing the page area of the window with ffmpeg (gdigrab), in physical pixels. */
async function startCapture(page) {
  if (scene === "warm") return;
  const g = await page.evaluate(() => ({
    sx: window.screenX, sy: window.screenY, ow: window.outerWidth, oh: window.outerHeight,
    iw: window.innerWidth, ih: window.innerHeight, dpr: window.devicePixelRatio,
  }));
  const x = Math.max(0, g.sx + (g.ow - g.iw) / 2);
  const y = g.sy + (g.oh - g.ih) - (g.ow - g.iw) / 2;
  const w = g.iw;
  const h = g.ih;
  log("capture", JSON.stringify(g), { x, y, w, h });
  grab = spawn("ffmpeg", ["-loglevel", "error", "-y", "-f", "gdigrab", "-framerate", "30", "-draw_mouse", "1",
    "-offset_x", String(x), "-offset_y", String(y), "-video_size", `${w}x${h}`, "-i", "desktop",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", join(outDir, `${scene}.mp4`)],
    { stdio: ["pipe", "inherit", "inherit"] });
  videoStart = Date.now() + 350; // ffmpeg's first frame lands a moment after spawn
  marks.length = 0;
}
async function stopCapture() {
  if (!grab) return;
  const done = new Promise((r) => grab.on("close", r));
  grab.stdin.write("q");
  await done;
}

// Tap every AudioContext: whatever plays to the speakers is also recorded.
await ctx.addInitScript(() => {
  const recs = [];
  window.__audioRecs = recs;
  const Orig = window.AudioContext;
  window.AudioContext = class extends Orig {
    constructor(...a) {
      super(...a);
      try {
        const tap = this.createMediaStreamDestination();
        this.__tap = tap;
        const rec = new MediaRecorder(tap.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 192000 });
        const entry = { start: Date.now(), chunks: [], rate: this.sampleRate };
        rec.ondataavailable = (e) => e.data.size && entry.chunks.push(e.data);
        rec.start(1000);
        entry.rec = rec;
        recs.push(entry);
      } catch {
        /* recording is best effort */
      }
    }
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = connect.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && this.context.__tap) connect.call(this, this.context.__tap);
    return r;
  };
  window.__dumpAudio = async () => {
    const out = [];
    for (const e of recs) {
      if (e.rec.state !== "inactive") {
        await new Promise((res) => {
          e.rec.onstop = res;
          e.rec.stop();
        });
      }
      const blob = new Blob(e.chunks, { type: "audio/webm" });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      out.push({ start: e.start, rate: e.rate, b64: btoa(s) });
    }
    return out;
  };
});

const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("pageerror", (e) => log("pageerror", e.message));
const marks = [];
const mark = (name) => {
  marks.push({ name, t: (Date.now() - videoStart) / 1000 });
  log("mark", name);
};

async function enter(withSound = true) {
  await page.getByRole("button", { name: withSound ? /enter the lab/i : /enter in silence/i }).click();
  mark("entered");
}

async function stitch(names) {
  for (const n of names) {
    const jar = page.locator(".jar", { hasText: n });
    await jar.waitFor();
    await page.waitForFunction((n) => {
      const j = [...document.querySelectorAll(".jar")].find((x) => x.textContent.includes(n));
      return j && !j.disabled;
    }, n, { timeout: 60_000 });
    for (let k = 0; k < 4 && (await jar.getAttribute("aria-pressed")) !== "true"; k++) {
      await jar.click();
      await sleep(1300);
    }
    mark(`stitched ${n}`);
    await sleep(900);
  }
}

async function throwSwitch() {
  // A key press throws it with the same spring animation, and never selects page text the way a drag can.
  const h = page.getByRole("button", { name: "Throw the switch" });
  await h.hover();
  await sleep(600);
  await h.press("Enter");
  mark("switch thrown");
}

async function waitAlive(minutes = 40) {
  await page.waitForSelector(".lab--alive", { timeout: minutes * 60_000 });
  mark("alive");
}

async function waitTurn() {
  await page.waitForFunction(() => {
    const s = document.querySelector(".talk__status")?.textContent ?? "";
    return !/Thinking|Hearing|Listening/.test(s);
  }, null, { timeout: 180_000 });
}

async function say(text) {
  const input = page.getByLabel("Say something to the creature");
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.keyboard.type(text, { delay: 55 });
  await sleep(400);
  await page.getByRole("button", { name: "Say", exact: true }).click();
  mark(`said: ${text}`);
  await sleep(600);
  await waitTurn();
  mark("reply done");
  log("talk:", (await page.locator(".talk__log").innerText().catch(() => "")).replaceAll("\n", " / "));
}

async function talkByMic() {
  const mic = page.getByRole("button", { name: "Hold to talk" });
  await mic.scrollIntoViewIfNeeded();
  await sleep(700);
  const b = await mic.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  mark("mic down");
  await sleep(5400);
  await page.mouse.up();
  mark("mic up");
  await sleep(800);
  await waitTurn();
  mark("reply done");
  log("talk:", (await page.locator(".talk__log").innerText().catch(() => "")).replaceAll("\n", " / "));
}

async function scrollToLab() {
  await page.evaluate(() => document.querySelector(".lab")?.scrollIntoView({ block: "start" }));
}

try {
  if (scene === "warm") {
    await page.goto(`${SITE}/?tier=full`);
    const gpu = await page.evaluate(async () => {
      const a = await navigator.gpu?.requestAdapter();
      return a ? `${a.info?.vendor} ${a.info?.architecture} f16=${a.features.has("shader-f16")}` : "no WebGPU";
    });
    log("gpu", gpu);
    await enter(false);
    await stitch(["Brain", "Eyes", "Ears", "Voice", "Memory"]);
    await page.getByRole("button", { name: "Throw the switch" }).press("Enter");
    const t0 = Date.now();
    const timer = setInterval(async () => {
      const loads = await page.evaluate(() => [...document.querySelectorAll(".load")].map((l) => l.innerText.replace(/\n/g, " ")).join(" | ")).catch(() => "");
      log(`${Math.round((Date.now() - t0) / 1000)}s`, loads);
    }, 30_000);
    await waitAlive(90);
    clearInterval(timer);
    log("missing:", await page.locator(".missing").allInnerTexts());
    // warm the eyes too (MediaPipe files) and leave a first memory to recall later
    await page.getByRole("button", { name: /open its eyes/i }).click();
    await page.waitForSelector(".talk__sees", { timeout: 120_000 });
    log("eyes:", await page.locator(".talk__sees").innerText());
  }

  if (scene === "wake") {
    // start with a creature that has never met anyone
    await page.goto(`${SITE}/?tier=full`);
    await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase("revenant-memory"); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
    await page.goto(`${SITE}/?tier=full`);
    await page.bringToFront();
    await startCapture(page);
    mark("gate");
    await sleep(6500); // let the title breathe
    await enter(true);
    await sleep(5200); // the body assembles
    await stitch(["Brain", "Ears", "Voice", "Memory", "Eyes"]);
    await sleep(800);
    await throwSwitch();
    await waitAlive(10);
    await sleep(6000); // lightning, first words
    await say("Hi, I'm Abbas. I love thunderstorms.");
    await sleep(1500);
    await page.getByRole("button", { name: /open its eyes/i }).click();
    mark("eyes opening");
    await page.waitForSelector(".talk__sees", { timeout: 120_000 });
    await page.waitForFunction(() => /sees a/i.test(document.querySelector(".talk__sees")?.textContent ?? ""), null, { timeout: 60_000 }).catch(() => {});
    mark("eyes open");
    await sleep(1500);
    await say("What do you see right now?");
    await sleep(2500);
  }

  if (scene === "memory") {
    await page.goto(`${SITE}/?tier=full`);
    await page.bringToFront();
    await startCapture(page);
    await sleep(1500);
    await enter(true);
    await sleep(5200);
    await stitch(["Brain", "Voice", "Memory"]);
    await throwSwitch();
    await waitAlive(10);
    await sleep(5000);
    await say("Do you remember what kind of weather I love?");
    await sleep(3000);
  }

  if (scene === "tiny") {
    await page.goto(`${SITE}/?tier=tiny`);
    await page.bringToFront();
    await startCapture(page);
    await sleep(1000);
    await enter(true);
    await sleep(5200);
    await stitch(["Brain", "Memory"]);
    await throwSwitch();
    await waitAlive(5);
    await sleep(6000);
  }
} catch (e) {
  log("ERROR", e.message);
  await page.screenshot({ path: join(outDir, "error.png") }).catch(() => {});
} finally {
  if (scene !== "warm") {
    const audio = await Promise.race([
      page.evaluate(() => window.__audioRecs?.length ? window.__dumpAudio() : []).catch(() => []),
      sleep(20_000).then(() => (log("audio dump timed out"), [])),
    ]);
    audio.forEach((a, i) => writeFileSync(join(outDir, `audio${i}.webm`), Buffer.from(a.b64, "base64")));
    writeFileSync(
      join(outDir, "timing.json"),
      JSON.stringify({ videoStart, audio: audio.map((a, i) => ({ file: `audio${i}.webm`, offset: (a.start - videoStart) / 1000 })), marks }, null, 2),
    );
  }
  await stopCapture();
  await ctx.close();
}
