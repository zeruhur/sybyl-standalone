# Roadmap

Planned changes for the standalone app. Items 1-12 were planned on 2026-09-27 (1-10 done on 2026-10-05/06). Items 13-27 were added on 2026-12-14. Pick up the rest as needed.

## Engineering health

1. ~~**Test suite (Vitest).**~~ Done 2026-10-05: `npm test` (Vitest) runs `src/**/*.test.ts`, covering the parser, dashboard, dice/card notation, dice/oracle/card engines, cut-up, `compileFrontmatter()` (moved to `lib/frontmatter.ts`), the composer parser, `insertFootnote`/`setHeadingLevel` (jsdom), and the `history.ts` timestamp codec. Still untested: providers, `promptBuilder.ts`, `vault.ts`, and all React components.
2. ~~**CI gate.**~~ Done 2026-10-05: `ci.yml` runs the tests after `tsc`, and `release.yml` has a `verify` job (tsc + tests) that `create-release` depends on. Node bumped 20 → 22 in both, since Vitest 5 requires it.
3. ~~**External-change detection.**~~ Done 2026-10-05, by comparing content rather than modified time. `vault.ts` keeps each note's raw text as of Sybyl's last open or write. `writeVaultFile` re-reads the file first and throws `ExternalChangeError` on a mismatch. `App.tsx` shows `ConflictModal` (keep mine / load the outside version, with the losing side snapshotted first). Opening a note now reads it fresh from disk, where it used to use the copy cached in the sidebar list. Window focus reloads the open note silently when there are no unsaved edits. No live file watcher: an outside edit is noticed on focus or on the next save.

## LLM layer

4. ~~**Streaming responses.**~~ Done 2026-10-06. `generate(request, signal, onText)` streams on all four providers through `providers/stream.ts`: SSE for Anthropic/OpenAI/Gemini, NDJSON for Ollama, plus a JSON fallback for OpenAI-compatible servers that ignore `stream`. `lib/liveOutput.ts` writes the output into the editor as it arrives. Each update re-formats the whole text so far and replaces its own span. A CM6 state field maps the span through the user's edits. Updates stay out of undo history and out of autosave (`docWithoutLiveOutput`). The final text is committed as one undoable insert, and Regenerate streams over the old output. Raw commands (Digest Source etc.) show a character count in the status line.
5. ~~**Anthropic prompt caching.**~~ Done 2026-10-05. There are two `cache_control` breakpoints (5-minute TTL) in `providers/anthropic.ts`: one on the system prompt (rules, Lonelog addendum, `game_context`), one on the last attached source. The varying question comes after both. Also fixed an invalidator: the system prompt used `pcs`, which `compileFrontmatter` rewrites with each PC's current state on every save, so any HP/stress change broke the cache. It now carries PC names only, and the state still goes in the per-request Lonelog context. Cache reads show in the completion status ("N prompt tokens from cache"). Prefixes below the model's minimum (1024 tokens for the default Sonnet 4.5) don't cache, so this pays off once a note has a digested `game_context` or sources.
6. ~~**Token and cost visibility.**~~ Done 2026-10-06, tokens only. The done status reads `Tokens: N in (M cached) · K out` (`lib/usage.ts`). Providers now normalize usage to one meaning: `inputTokens` excludes cached tokens, which OpenAI and Gemini count inside their prompt totals, and `outputTokens` includes thinking, which Gemini reports separately. No prices: per-model price tables go stale, and a wrong cost figure is worse than none. If wanted later, a user-entered price per model in Settings would avoid the staleness problem.

## Play features

7. ~~**Persist the Chaos Factor per note.**~~ Done 2026-10-06 as the `chaos_factor` frontmatter field. It's read through `normalizeChaosFactor()` (oracleEngine.ts: rounds and clamps to 1-9, defaults to 5) and written by the Toolkit's CF input or the Edit Campaign Info dialog (a 1-9 select) via `updateActiveFrontmatter`. Campaign Info shows it. With no note open, the value is session-only as before. It still changes only when the user changes it. This also fixed a race that came before this item: overlapping writes to one note could report Sybyl's own write as an outside change. `writeVaultFile` now queues writes per path.
8. ~~**Toolkit roll/draw log.**~~ Done 2026-10-06 as a History tab in the Toolkit. The session-only log is kept in App state (`toolkitLog`, `lib/toolkit/history.ts`, capped at 200). App's toolkit handlers record results through `logToolkit()`; Custom Deck draws are logged by file name and aren't insertable.
9. ~~**Persist card deck state per note.**~~ Done 2026-10-06. Each note's deck is a sidecar file, `<vault>/.deck-state/<note>.json` (`lib/toolkit/deckState.ts`), not frontmatter, where up to 78 card tokens would clutter the YAML. It loads when the note opens and is saved by App's `updateDeck()` on every draw, reshuffle or deck change; saves to one file are queued. The file is deleted with the note. A damaged or hand-edited file that isn't exactly the deck's cards is ignored, and the note starts a fresh deck. Custom image decks followed on 2026-11-16, in `<note>.custom.json`: cards are stored by file name and matched back to the deck folder's images on load, so a folder whose images changed starts a fresh shuffle.
10. ~~**Dice grammar Part II (first slice).**~~ Done 2026-10-06: min/max, compounding (`!!`), and re-roll (`r`/`ro`). The engine now parses with a tokenizer, so modifiers can be written in any order and run in the spec's priority order (`5d10!k2` didn't parse before). The highlighter matches the same grammar. The rest followed on 2026-11-16: penetrating, unique, critical success/failure, sorting, several keep/drop together, group rolls and arithmetic. The only thing left out is keep/drop on a single-sub-roll group.

## Platform

11. **Android folder access (SAF).** Add a custom Kotlin plugin command using `ACTION_OPEN_DOCUMENT_TREE` with a persisted URI permission, and adapt `vault.ts` to work with `content://` URIs. This is a multi-day native job, so do it only if the app sees real Android use.
12. **Confirm the Android API-key persistence fix** (v0.14.1) on a real device.

## Second round (planned 2026-12-14)

Suggested order: 24 first (split `App.tsx` before adding more handlers to it), then 13 and 18-20 (faster day-to-day play, all built on the existing tag replay in `tags.ts`), then 14-16 and 21, then the rest. 27 is low priority.

### Play features

13. **Interactive Dashboard.** The Dashboard is read-only today. Add controls that append the matching Lonelog line to the log: +1/-1 on a clock or track (`[Clock:Alarm+1]`), a thread state change, PC stat changes (`[PC:Alex|HP-2]`). State keeps coming from the tag replay, so the log stays the only source of truth. Use the same insertion path as composer log lines (`appendLogLine`, which joins the trailing code block).
14. **Story-so-far summary for long campaigns.** The model reads only the last `lonelogContextDepth` lines in full, so older scenes reach it only as tag state. Add a `story_so_far` frontmatter field, updated on request by a command ("Summarize closed scenes") that summarizes scenes not yet covered. Send it in the per-request user message, not the system prompt, so the Anthropic prompt cache stays valid (see `promptBuilder.ts`'s byte-stability rule). Show it in Campaign Info, and make it editable there.
15. **End-scene procedure.** A "Close scene" command (and composer button) that walks the open threads (keep, close, change state) and offers a Chaos Factor adjustment. Every change is proposed and confirmed by the user, in line with the manual-only stance on frontmatter; nothing changes automatically.
16. **Story export to Markdown and PDF.** Turn the log into a readable journal: sessions and scenes as chapters, Lonelog notation either hidden or rendered with styling (choose in the export dialog), meta notes and asides dropped, frontmatter as a title page. Markdown export writes a clean `.md`. PDF export renders the same HTML used by reading mode (item 21). Decide between the webview's print-to-PDF (no new dependency, but desktop-only and less control) and a JS PDF library (works on Android too). Shares its renderer with item 21.
17. **Meaning tables for the oracle.** Two-word prompts (action + theme, descriptor + subject) in the Toolkit Oracle tab for open questions, with no AI call. Original word lists in `wordGenerators.ts`, same rule as before: no published product's tables. Inserted as a `tbl:` line.

### UI

18. **Scene index.** A navigable list of sessions and scenes (`S12`, `T2-S1`, …) from the parser, as a drawer tab or a collapsible pane, that scrolls the editor to the scene header. Highlight the scene the cursor is in.
19. **Tag tooltips.** Hovering a `[N:]`, `[L:]`, `[PC:]`, `[Thread:]`, `[Clock:]` or `[Track:]` tag shows that element's current state from the tag replay (e.g. "Jonah: hostile, injured"). A CM6 `hoverTooltip` over the existing tag highlighter.
20. **Name autocomplete.** After `[N:`, `[L:`, `[PC:`, `[Thread:` etc., suggest the elements already in the log (CM6 `autocompletion`), so a typo doesn't create a duplicate NPC.
21. **Reading mode.** A toggle that shows the log laid out as a journal instead of source. Read-only, same renderer as the export (item 16).
22. **Onboarding.** On first launch (empty vault), offer a sample campaign already played for a few scenes, showing tags, clocks, threads, oracle lines and dice. Point to the user guide from there.
23. **Translatable UI with dictionaries.** Move every UI string into locale dictionaries (`app/src/locales/en.json` as the reference, one file per language), with a language picker in Settings and English fallback for any missing key, so native speakers can contribute a translation by adding one JSON file. Ship English and Italian. Add a test that checks every locale's keys against `en.json` (missing keys are allowed and reported, unknown keys fail) and a short contributor guide. Covers the interface only: the AI's prompts and the Lonelog notation stay as they are, and the language the AI writes in is a separate question.

### Engineering health

24. **Split `App.tsx`.** It's about 2,050 lines. Move state and handlers into hooks (`useGeneration`, `useToolkit`, `useVaultState`, `useActiveNote`), so App only composes them. No behavior change; do it before items 13-16, which add more handlers to it.
25. **Provider tests for OpenAI, Gemini and Ollama.** Only Anthropic has request/stream tests today. Cover request shapes (reasoning-model parameters, `thinkingBudget`, source handling) and stream parsing with `src/test/stream.ts`.
26. **Component tests.** Start with the components that hold logic: `PlayComposer`, `ConflictModal`, `ToolkitPanel`, `FileSwitcher`'s matching.

### Low priority

27. **Very light VTT.** A map view for the active note: a background image from the vault (e.g. `<vault>/maps/`), an optional grid, and draggable tokens for the PCs, NPCs and locations named in the log's tags. Single user, no networking, no rules automation, no fog of war in the first version. Token positions saved in a sidecar file (`<vault>/.map-state/<note>.json`, same pattern as `.deck-state/`), not in the note. To be scoped before starting: whether moving a token should ever write to the log.
