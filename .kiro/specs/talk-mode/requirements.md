# Requirements Document

## Introduction

The talk loop is the creature's conversation layer. Once every stitched part has loaded (or failed),
the site enters talk mode: the visitor speaks or types, the creature recalls memories, streams a
reply token by token, speaks it sentence by sentence, and optionally sees through the camera.
Every part is optional: the creature changes when a part is missing, but it never crashes.

This spec documents the talk loop exactly as built in `site/src/mind.ts`,
`site/src/components/Talk.tsx` and `site/src/components/Lab.tsx`.

## Glossary

- **turn**: one exchange — a visitor's input plus the creature's full reply.
- **heard**: microphone audio, recorded with `startRecording`, transcribed by the ears to text.
- **typed**: text the visitor enters in the input field.
- **reply**: the creature's response string, streamed token by token from the brain.
- **subtitle**: the last two sentences of the current reply, shown live while the brain streams.
- **spoken**: audio rendered by the voice (or the browser's built-in speech) for one sentence.
- **memory**: a past statement stored in IndexedDB by the memory handle.
- **scripted line**: a fixed fallback line used when no brain is loaded.
- **organ**: one of `brain`, `eyes`, `ears`, `voice`, `memory` as defined in `organs.ts`.
- **sigil**: the device probe result, used to pick model tiers.

## Requirements

### Requirement 1: Input — hear or type

**User Story:** As a visitor, I want to speak into the microphone or type, so I can talk to the creature
the way that is natural for me.

1. WHEN the creature has ears, THE Talk component SHALL show a mic button the visitor can hold to record.
2. WHILE the mic button is held, THE state SHALL be `listening` and the status line SHALL say "Listening… let go when you're done."
3. WHEN the button is released, THE component SHALL transcribe the recorded 16 kHz audio by calling `ears.transcribe(samples)`.
4. WHILE transcribing, THE state SHALL be `hearing` and the status line SHALL say "Hearing you…".
5. IF `transcribe` returns an empty string, THE component SHALL show "It heard only silence. Hold the button while you speak." and SHALL NOT start a turn.
6. IF `transcribe` throws, THE component SHALL show "It couldn't make out the words. Try again, or type." and SHALL NOT start a turn.
7. WHEN the creature has no ears, THE mic button SHALL NOT be shown. The input placeholder SHALL say "Type to it…".
8. THE text input SHALL accept up to 300 characters.
9. WHEN the form is submitted, THE component SHALL trim the text, start a turn, and clear the input field.
10. WHILE a turn is in progress (state `thinking`), BOTH the submit button and the text input SHALL be disabled.

### Requirement 2: Turn — recall, think, speak

**User Story:** As the creature, I want to recall what I know about the visitor, think of a reply, and
speak it, so each conversation feels continuous and alive.

1. AT the start of each turn, IF a memory handle exists, THE Mind SHALL call `memory.recall(text, 3)` and use any memories whose score exceeds 0.35 (or 0.3 for the keyword-only tier) and that do not duplicate the visitor's input verbatim.
2. THE brain's context SHALL be built as: a system prompt, up to the last 6 history messages, and the visitor's input appended with any recalled memories and camera description.
3. THE system prompt SHALL describe the creature's persona (newly awakened, curious, theatrical, gentle, one to three short sentences) and SHALL list which senses are absent (no memory → "You will forget this person when they leave"; no eyes → "You have no eyes and cannot see").
4. THE brain's reply SHALL be streamed token by token; each token SHALL be reported through `onToken` so the subtitle updates live.
5. THE reply SHALL be stopped after three sentences. Any tokens after the third sentence SHALL be discarded and the stream SHALL be interrupted.
6. THE voice SHALL speak each sentence as soon as the brain finishes it, not after the full reply is ready. Sentence N+1 is queued behind sentence N.
7. THE voice stream SHALL use `voice.speakStream(sentence, { signal })` and play each audio buffer through `playSamples`.
8. WHEN the voice handle is absent but the `voice` organ is stitched, THE creature SHALL fall back to the browser's built-in speech for each sentence.
9. WHEN the `voice` organ is not stitched, THE creature SHALL NOT speak. Subtitles and the conversation log are the only output.
10. AFTER the full reply is received and all speech is queued, THE Mind SHALL append `{ role: "user", content: text }` and `{ role: "assistant", content: full }` to the conversation history.
11. IF the visitor's input is at least three words and does not end with `?`, THE Mind SHALL call `memory.remember(text)` in the background (fire-and-forget, errors ignored).

### Requirement 3: Fallback — no brain

**User Story:** As the creature without a brain, I want to say something that explains my state, so the
visitor is not confused by silence.

1. WHEN no brain handle is loaded, THE creature SHALL rotate through a fixed list of scripted lines: each call to `reply` advances one step through the cycle.
2. SCRIPTED lines SHALL be: "I... I am awake. But my thoughts are borrowed. I have no brain of my own yet." / "Your words reach me, but I cannot think about them. Stitch a brain on me." / "I only know the words I was given. Give me a brain, and I will find my own." / "Something is missing up here. Something that thinks."
3. EVEN without a brain, THE voice SHALL speak the scripted line (using whatever fallback is available).

### Requirement 4: Eyes — camera

**User Story:** As a visitor, I want to let the creature see my camera, so it can describe what it sees.

1. WHEN the `eyes` organ is stitched, THE Talk component SHALL show an "Open its eyes (camera)" button.
2. WHEN clicked, THE component SHALL call `openEyes()` from the circle public API and transition to `opening` state; the button SHALL be disabled while opening.
3. IF `openEyes()` succeeds, THE component SHALL attach the video element to the eye viewport and set a 700 ms interval to refresh the `sees` label from `mind.eyes.describe()`.
4. IF `openEyes()` throws, THE component SHALL show the error message and return to the `closed` state.
5. WHEN eyes are open, THE Mind SHALL include the camera description in the brain's context: "(Through their camera you can see …)."
6. WHEN the `eyes` organ is not stitched, THE camera button SHALL NOT be shown.

### Requirement 5: Abort and cleanup

**User Story:** As a visitor, I want to unplug the creature, so it stops and frees my device's memory.

1. WHEN the Talk component unmounts, any in-progress turn SHALL be aborted via `AbortController.abort()`.
2. WHEN the visitor clicks "Unplug it", THE Lab SHALL call `mind.banish()`, which stops all workers, closes the camera, and stops any browser speech.
3. IF a turn is aborted (`code === "ABORTED"`), THE component SHALL NOT show an error.
4. IF a turn fails for any other reason, THE component SHALL show "Its thoughts scattered. Try again."

### Requirement 6: Conversation log

**User Story:** As a visitor, I want to read back the conversation, so I can see what was said.

1. THE Talk component SHALL maintain an ordered log of all turns, labelled "You" or "It".
2. AFTER the creature's full reply is received, THE log SHALL append the creature's turn.
3. THE log SHALL auto-scroll to the latest entry after each update.
4. THE log is only shown after the first turn (when `log.length > 0`).

### Requirement 7: First words

**User Story:** As the creature, I want to say something the moment I come alive, so the visitor knows I
am ready.

1. WHEN the creature transitions to `alive`, THE Lab SHALL compute first words based on which parts are
   present (using `firstWords()` from `organs.ts`) and display them as the initial subtitle.
2. AFTER a 700 ms delay, THE Lab SHALL call `mind.say(first, { onSpeaking })` to speak the first words.
3. First-words logic (in priority order, all assume brain is present):
   - all 5 parts: "I can see you. I can hear you. And I will remember this. Hello."
   - no eyes: "Why is it so dark in here?"
   - no ears: "Your lips are moving. I hear nothing."
   - no voice: "(It mouths a word. No sound comes out.)"
   - no memory: "Hello. Have we met? I won't remember."
   - otherwise: "Hello."
   - no brain: "…"

### Requirement 8: Accessibility

1. THE mic button SHALL have `aria-label="Hold to talk"` and `aria-pressed` reflecting `listening` state.
2. THE status paragraph SHALL have `aria-live="polite"`.
3. THE conversation log SHALL have `role="list"` / `aria-label="Conversation"` via an `<ol>`.
4. THE text input SHALL have `aria-label="Say something to the creature"`.
5. THE mic button SHALL be keyboard-activatable: `Space` or `Enter` keydown starts recording; keyup stops it.
