
## Task 01 device-sigil
I built probeDevice + chooseTier, tested 5 cases with plain Node because npm was blocked, all 5 passed (full, small, small, tiny, none). Code committed on feature/device-sigil, waiting to push to Revenant.

## Task 04 - Make Parts Real - DONE 2026-11-20

- local-ai.md fixed: no blanks, Memory + Voice + Storage, guard CHECK PASSED
- memory.ts: real IndexedDB + MiniLM, remember/recall/forget/forgetAll
- summon.ts: real progress, abort everywhere, splitSentences keeps trailing text, no fake memory
- part.worker.ts: understands init + speak/remember/recall/forget
- playground/main.ts: uses summon(), voice + memory PASS via summon()
- Tests: 22 passed, typecheck: 0 problems

## 2026-11-28 - talk-mode spec and model-ID check (Kiro Crew, Kiro CLI signed in with GitHub)
- Prompted Kiro to read `.kiro/steering/` first, check every model ID in `circle/src/parts/registry.ts` with the `circle` MCP server, and write a spec for the talk loop as already built, without touching code.
- Kiro Crew did not load `.kiro/settings/mcp.json` as a live tool, so Kiro started `circle-mcp/src/server.mjs` itself and called `verified_models` and `check_model_id` over stdio JSON-RPC. Result: every real model ID verified; it correctly explained `keywords` as the tiny-tier sentinel documented in `local-ai.md`, not a model.
- Kiro wrote `.kiro/specs/talk-mode/` (requirements in EARS form, design, tasks: 29 tasks, all already implemented). Reviewed against `site/src/mind.ts`, `Talk.tsx` and `Lab.tsx` before committing. Cost: 4.43 Kiro credits.
- Each shell command Kiro wanted to run was read and approved once; all were read-only checks.
