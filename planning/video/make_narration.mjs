// Generates the video narration and the fake microphone line with Kokoro (CPU, q8).
// Usage: node planning/video/make_narration.mjs <outDir>
import { readFileSync } from "node:fs";
import { KokoroTTS } from "kokoro-js";
const out = process.argv[2];
const lines = JSON.parse(readFileSync(new URL("./narration.json", import.meta.url), "utf8"));
const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
for (const l of lines) {
  const a = await tts.generate(l.text, { voice: l.voice, speed: l.id === "mic" ? 1 : 0.92 });
  a.save(`${out}/${l.id}.wav`);
  console.log(l.id, (a.audio.length / a.sampling_rate).toFixed(2));
}
