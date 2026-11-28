# Demo video kit

Everything for the submission video (target 2:30, limit 3:00). Large working files live in `D:\RevenantVideo` (narration WAVs, title-card clips, soundtrack, the browser profile with all five models cached, and recordings).

| File | What it does |
|---|---|
| `narration.json` | The narrator's lines (Kokoro `af_heart`) |
| `make_narration.mjs` | Generates the narration WAVs with Kokoro in Node |
| `cards.html` | Title cards: cold open, "two hundred years later", Built with Kiro, end card |
| `record_cards.mjs` | Records each card to a clip (run from `site/`) |
| `edit.py` | Cuts the final video: grade, captions, narration over the page's own sound, ducking, loudness |
| `record.mjs` | Drives the local site in a visible Chromium window, captures the page area with ffmpeg and taps the page's own audio. Scenes: `warm`, `wake`, `memory`, `tiny` |

To record the main scene (about 8 minutes of heavy GPU work; keep the laptop free, close Internet Download Manager first):

```bash
npm run build -w site
cd site && npx vite preview --port 4173 --strictPort
# in another terminal, from site/:
SITE=http://localhost:4173 node ../planning/video/record.mjs wake D:/RevenantVideo
```

Status on 28 Nov: done. `edit.py` cuts the final 2:24 video (`python planning/video/edit.py D:/RevenantVideo`), written to `D:\RevenantVideo\Revenant_demo.mp4` and copied to `planning/video/Revenant_demo.mp4` (git-ignored).
