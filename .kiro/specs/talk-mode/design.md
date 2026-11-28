# Design Document

## Overview

```
Lab (phase="alive")
  │  reanimate() builds Mind(handles, stitched)
  │  firstWords → mind.say(first)
  │
  └─► Talk (mind, hasEyes, onLine, onSpeaking)
        │
        ├── mic held ──► startRecording() ──► stop() → Float32Array
        │                                              │
        │                                              ▼
        │                              ears.transcribe(samples) → string
        │
        ├── text submit
        │
        └── send(text)
              │
              ▼
           Mind.reply(text, { onToken, onSpeaking, signal })
              │
              ├─ memory.recall(text, 3)        ← top-3 memories, score-filtered
              │
              ├─ eyes?.describe()              ← current camera label (optional)
              │
              ├─ brain.ask(messages, { signal, maxTokens: 90 })
              │     async iterable of string tokens
              │     stopped after 3 sentences (enough.abort())
              │
              ├─ splitSentences(full) → per sentence:
              │     mind.say(sentence)
              │       ├─ voice.speakStream(sentence) → Audio per sentence
              │       │     playSamples(audio) → onSpeaking(true/false)
              │       └─ [fallback] speakBrowser(sentence) → onSpeaking(true/false)
              │
              ├─ onToken(full)                 ← subtitle updated live
              │
              └─ memory.remember(text)         ← fire-and-forget for statements ≥ 3 words
```

## Files

| File | Role |
|---|---|
| `site/src/mind.ts` | `Mind` class: `reply`, `say`, `banish`; `summonParts`; `startRecording`; `failureLine`. |
| `site/src/components/Talk.tsx` | UI: mic button, text input, conversation log, eye viewport. Calls `mind.reply`. |
| `site/src/components/Lab.tsx` | Orchestrator: phase state machine, `summonParts`, `reanimate`, `unplug`, renders `Talk`. |
| `site/src/organs.ts` | `firstWords(parts)`: first words by part set; `ORGAN_BY_ID` for failure messages. |
| `site/src/sound.ts` | `playSamples`, `speakBrowser`, `stopSpeech`. |
| `circle/src/index.ts` | Public API: `openEyes`, `splitSentences`, handle types. |

## State machines

### Lab phase

```
idle ──(reanimate, parts.size > 0)──► charging ──(all loaded or failed, min 1800 ms)──► alive
 ▲                                        │
 └────────────────(unplug)────────────────┘
```

- `charging`: `summonParts` runs; each part goes through `waiting → (progress events) → ready | failed`.
- `alive`: `Mind` is live. `Talk` is mounted.
- `unplug` aborts any in-flight load, calls `mind.banish()`, resets to `idle`.

### Talk state

```
ready ──(mic down)──► listening ──(mic up)──► hearing ──(transcribed)──► ready ──(send)──► thinking ──► ready
                                                                 └─(empty / error)──► ready
```

- `busy = state !== "ready" && state !== "listening"` gates the mic button and text input.

### Eyes state

```
closed ──(openEyes button)──► opening ──(success)──► open
                                        └─(error)──► closed
```

## Key decisions

- **Sentence-at-a-time speech.** The brain streams tokens. `flush(final)` calls `splitSentences` on the
  accumulated reply after every token and queues any sentence that is known complete (all but the last
  one while streaming). Each sentence's speech is chained with `.then()` on the previous, so sentence N
  plays before N+1 starts.

- **Three-sentence cap.** Small models ramble. After `splitSentences(full).length > 3`, the loop breaks,
  `enough.abort()` interrupts the brain, and only the first three sentences are spoken and logged.

- **Context shape.** System prompt → last 6 history messages → user turn. Recalled memories and the
  camera description are appended to the user turn, not to the system prompt, because small models
  follow the end of their context most reliably.

- **Score threshold.** The memory handle returns up to 3 results. The Mind filters them: `score > 0.35`
  for embedding-based recall, `score > 0.3` for keyword-only (tiny tier). Results that duplicate the
  visitor's own input verbatim are also excluded.

- **fire-and-forget remember.** `memory.remember` is not awaited; errors are swallowed. This keeps the
  turn latency clean — the round trip to IndexedDB (and optional embedding) does not delay the reply.

- **No brain → scripted cycle.** The `Mind` class keeps a `scripted` counter, so repeated questions
  cycle through four different lines rather than repeating.

- **First words depend on living parts.** `reanimate` builds the `living` set only from parts that are
  in `stitched` AND that actually loaded (failed handles are excluded, except `eyes` and `voice` which
  are determined differently). This means a brain that failed to load is treated as absent.

- **Minimum charge time.** Even if models load in 500 ms from cache, the lab waits at least 1800 ms
  (or 300 ms with `prefers-reduced-motion`) so the coil animation is visible.

## Missing-part behaviour

| Missing part | Effect |
|---|---|
| `brain` absent | Scripted lines cycle. No context, no history, no memory recall. |
| `brain` load failed | Same as absent; `failureLine` shows "It wakes, but can only repeat what it was taught." |
| `ears` absent or failed | No mic button. Text input is the only input. |
| `voice` absent | `mind.say` returns immediately without speaking. Subtitles and log still work. |
| `voice` loaded but Kokoro failed during `say` | Falls back to `speakBrowser` for that line. |
| `voice` load failed | Same as absent; `failureLine` shows "It will speak with the browser's built-in voice instead." |
| `memory` absent or failed | `recalled = []`; no remember call. `failureLine` shows "It will forget you when you leave." |
| `eyes` absent | No camera button in Talk. `eyes?.describe()` returns `""`, no vision context in prompt. |

## Error handling

- `mind.reply` throws only if the brain throws and the error code is not `ABORTED`. The Talk component
  catches it and shows "Its thoughts scattered. Try again."
- `voice.speakStream` throws `ABORTED` → `say` returns silently (no error shown).
- `voice.speakStream` throws anything else → falls through to `speakBrowser`.
- `memory.recall` throws → treated as `[]` (`.catch(() => [])` in `reply`).
- `ears.transcribe` throws → Talk shows the "couldn't make out the words" note.
- `openEyes` throws → Talk shows the error message; camera stays closed.
