# Sybyl User Guide

Sybyl is a neutral, third-person referee for solo tabletop RPGs. It never narrates your
character, never speaks as "you", and never invents lore — it interprets rolls, sets scenes, and
tracks state, and leaves the storytelling to you. This guide covers everything you can do in the
app. For the underlying note format, see [`lonelog.md`](lonelog.md); for building the app itself,
see [`BUILDING.md`](BUILDING.md).

## Contents

- [Getting started](#getting-started)
- [Notes and campaigns](#notes-and-campaigns)
- [The editor](#the-editor)
- [Playing: the composer](#playing-the-composer)
- [The side panel](#the-side-panel)
- [Scenes: the scene index](#scenes-the-scene-index)
- [Reading mode](#reading-mode)
- [Campaign Info panel](#campaign-info-panel)
- [Dashboard: threads, clocks, tracks](#dashboard-threads-clocks-tracks)
- [Version history](#version-history)
- [Commands](#commands)
- [The Toolkit](#the-toolkit)
- [Sources and rules grounding](#sources-and-rules-grounding)
- [Search and navigation](#search-and-navigation)
- [Settings and providers](#settings-and-providers)
- [Import and export](#import-and-export)
- [Themes](#themes)
- [Mobile (Android)](#mobile-android)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Troubleshooting](#troubleshooting)

## Getting started

On first launch, Sybyl asks you to **choose a vault folder** — a plain folder on disk where your
notes live as `.md` files. Nothing is uploaded anywhere except the text you explicitly send to an
AI provider when running a command.

1. Pick or create a folder for your vault.
2. In an empty vault, Sybyl offers the **sample campaign**: *The Salt Lantern*, a short mystery
   already played for three scenes. It shows every kind of Lonelog line (actions, rolls, oracle
   questions, table results, consequences) and tags that change over time, so the Dashboard,
   Scenes tab, tag tooltips and reading mode all have something to show. Look around, play on
   from the composer, and delete it when you're done. You can add it again any time from the
   screen shown when no note is open (**Add the sample campaign**).
3. Click **+ New Note** in the sidebar, fill in whatever campaign fields you know (all optional
   except type), and save.
4. Open **Settings** (the gear icon, top right) and add an API key for at least one provider (see
   [Settings and providers](#settings-and-providers)) if you want AI-backed commands. Everything
   under [The Toolkit](#the-toolkit) works with no API key at all.

Sybyl never picks a provider or model for you implicitly — whatever is set as the **Active
provider** in Settings is what every command uses.

## Notes and campaigns

Each `.md` file in your vault is one campaign or one-shot — not one scene, not one session. The
sidebar splits your vault into two collapsible sections, **Campagne in corso** (ongoing
campaigns) and **One-shot**, based on the note's `session_type`. Click a section's header to
collapse or expand it.

A note has two parts:

- **Frontmatter** — YAML metadata (title, ruleset, player, tone, etc.) that Sybyl reads to build
  every AI prompt. It's never shown in the editor itself; use the
  [Campaign Info panel](#campaign-info-panel) to see it, and **Edit Campaign Info** to change it.
- **Body** — the actual play log, written in [Lonelog notation](lonelog.md): scene headers,
  `[N:]`/`[L:]`/`[PC:]`/`[Thread:]`/`[Clock:]`/`[Track:]` tags, and beat-prefixed lines (`@` for
  actions, `d:` for rolls, `->`/`=>` for results and consequences).

You don't have to write Lonelog by hand — most commands insert correctly-tagged text for you.

## The editor

The main pane is a CodeMirror editor with full GFM support (tables, task lists, strikethrough,
autolinks) plus Lonelog-aware syntax highlighting for scene headers, tags, and dice/card notation
on `d:` and `tbl:` lines. Scene headers get a heading treatment and each beat line (`@`, `?`, `d:`,
`tbl:`, `->`, `=>`) a colored rule down its left edge, so a long log is easy to scan. On compact
lines (`@ Sneak d: 2d6=8 -> Fail => Seen`) every symbol is highlighted, and meta notes such as
`(note: …)` are dimmed. Meta notes aren't sent to the AI, except `(retcon: …)` and `(interp: …)`,
which correct or explain the story. Changes autosave about half
a second after you stop typing.

**Formatting.** Select some text and a small bubble appears above it with Bold, Italic,
Strikethrough, Code and Link. The full **formatting toolbar** is hidden by default; the **Aa**
button next to the note title shows or hides it (the choice is remembered). It has five buttons
inline (Bold, Italic, Code, Heading, Link) plus a **More** popover for the rest (Strikethrough,
Code block, Blockquote, Bullet list, Numbered list, Task list, Image, Table, Horizontal rule,
Footnote). The **Heading** button shows the current line's level and opens a row of level chips:
**¶** for plain text, then **H1**–**H6**. Picking the level the line already has removes it.

Keyboard shortcuts: Ctrl+B/I/E for Bold/Italic/Code, **Ctrl+1**–**Ctrl+6** to set a heading level
(pressing the current level again removes it), and **Ctrl+0** to turn the line back into plain
text. They work whether or not the toolbar is showing.

**The note menu.** Click the note's title in the header for everything that acts on the note as
a whole: **Edit campaign info**, **Save snapshot**, **Version history**, **Export note file…**,
**Export story…** and **Delete note…**. The sidebar only holds vault-level actions (New Note, Import, Change vault).

### Tag help

Hover over a tag such as `[N:Jonah]` or `[Clock:Alarm]` to see that element's current state, replayed
from the whole log: an NPC's tags, a clock's `3/6`, a thread's state. It's the same state the
Dashboard and the AI see.

While you type a tag's name, the editor suggests the names already used for that type: after `[N:`
it lists your NPCs, after `[L:` your locations, after `[Thread:` your threads, and so on. Pick one
with the arrow keys and Enter, so a typo doesn't start a second Jonah.

## Playing: the composer

The input line under the editor is the fastest way to play. Its first character picks what happens,
following Lonelog's own beat symbols, and Enter sends it:

| Type | What happens |
|---|---|
| `? Is the guard asleep?` | Ask Oracle — Sybyl rolls and interprets |
| `? Is the guard asleep? -> Yes, but` | Ask Oracle with a result you already rolled |
| `@ Pick the lock` | Declare Action — Sybyl narrates the consequences |
| `@ Pick the lock d: 2d6=8` | Declare Action with a roll result |
| `PC: Who sent you?` | Speak — your character says it, and the others answer in dialogue (`N (Marta): "Not here."`) |
| `PC: Who sent you? d: 2d6=8` | Speak with a roll result |
| `-> Yes, and` | Interpret an oracle result |
| `d: Strike 2d6+2 vs 8` | Log a roll, no AI. A dice expression without a result is rolled for you: `d: Strike 2d6+2=9 vs 8` |
| `tbl: Loot d100 -> A sword` | Log a table result, no AI (rolled the same way if it has no result) |
| `=> The door gives way` | Log a consequence, no AI |

The chips above the input (**? Oracle**, **@ Action**, **“ Speak**, **S Scene**, **-> Interpret**) do the same
without typing a symbol: pick one, then type plain text. **Scene** can be sent blank to let Sybyl
choose the setting, and **Interpret** can be sent blank to interpret whatever text you've selected
in the editor. **Expand**, **What now?** and **What can I do?** run immediately, and **More…** opens
the full command palette.

Everything sent from the composer is appended to the **end** of the log, where play continues.
Logged `d:`/`tbl:`/`=>` lines join the code block the log ends in, if there is one. The
command palette (Ctrl+K) still inserts at the cursor, for when you want output somewhere else.
Ctrl+J jumps to the composer from anywhere. The input is only cleared once the result has landed,
so a failed or cancelled request doesn't lose what you typed.

## The side panel

**Toolkit**, **Scenes**, **Dashboard** and **Info** in the command bar open one panel beside the editor, with a
tab for each. Clicking the button for the tab that's already showing closes the panel. Switching
tabs doesn't reset anything: a Toolkit roll result is still there when you come back from the
Dashboard. On narrow screens the panel slides up from the bottom instead, and tapping outside it
closes it.

## Scenes: the scene index

The **Scenes** tab of the side panel lists the note's sessions and scenes in order: every
`## Session N` (or analog `=== Session N ===`) heading and every scene header such as
`### S3 *Dark alley*` or `T2-S1 *City archives*`. Click one to move the cursor there and scroll it to
the top of the editor. The scene the cursor is in is highlighted, and the list updates as you type.

## Reading mode

The scroll button in the header (or **Reading Mode** in the command palette) shows the log as a
formatted journal in place of the editor: the campaign title, sessions as chapters, scene headers,
and the text set as a book. Click it again to go back to editing. A switch at the top picks what
you see:

- **Story**: only the narrative. Prose, actions (in italics) and consequences (`=>`) stay; dice,
  oracle questions and answers, table rolls, state tags and meta notes are left out. Character and
  place tags become plain names (`[N:Jonah|guard]` reads "Jonah").
- **With notation**: every line you logged, with the beat symbols in their colors and tags in a
  small typeface.

Code fences and meta notes such as `(note: check the rules)` never show in either. Reading mode is
read-only, but the composer still works: what you play is added to the log and appears in the
journal right away.

## Campaign Info panel

The **Info** tab of the side panel (the **Info** button) shows every campaign
frontmatter field at a glance: title, type, player, ruleset, genre, PCs, dates, tools, themes,
tone, notes, and the digested game context. Since the editor never renders frontmatter directly,
this is the only place to confirm a frontmatter edit actually landed. Its **Edit campaign info**
button runs the Edit Campaign Info command.

## Dashboard: threads, clocks, tracks

Click **Dashboard** in the command bar (needs an open note) to open the side panel's Dashboard
tab, showing every `[PC:]`, `[Thread:]`, `[Clock:]`, `[Track:]` and `[Timer:]` tag in the current
note, aggregated live as you type:

- **Characters** — each PC's numeric stats (`HP 8`, or `stat:HP 8, Stress 2`). Shown once a PC has
  been tagged.
- **Threads** — open ones are listed directly; closed ones collapse behind a "N closed" toggle.
- **Clocks** and **Tracks** — each renders as a labeled progress bar (`current/total`).
- **Timers** — each with its current count.
- **Other tags** — tags from add-ons, such as `[Deck:]` or `[Inv:]`, with their current state.

Tags follow Lonelog v1.7's update rules: a later tag changes the state instead of replacing it.
`[Clock:Ritual+1]` advances a clock, `[Clock:Ritual 8/12]` sets it, and
`[Thread:Escape|Open>Closed]` closes a thread. The dashboard reads the whole note, not just recent
lines, so nothing scrolls out of view.

You can also change state from the Dashboard. Each control writes the matching tag at the end of
the log, in the code block the log ends in, just like a line logged from the composer, so the log
stays the only record and Ctrl+Z undoes a click:

| Control | Writes |
|---|---|
| **−** / **+** on a clock, track or timer | `[Clock:Alarm+1]`, `[Timer:Dawn-1]` |
| **Close** / **Reopen** on a thread | `[Thread:Escape|Open>Closed]` |
| **−** / **+** on a PC stat | `[PC:Alex|HP-1]` |
| **+** next to a section title | a new element: `[Thread:Name|Open]`, `[Clock:Name 0/6]`, `[Track:Name 0/8]`, `[Timer:Name 3]` |

A clock or track's **+** stops at its size and **−** at zero. The controls are disabled while
Sybyl is generating.

## Version history

Two independent safety nets protect a note beyond CodeMirror's in-session undo:

- **Save snapshot** (note menu) — saves the note's current state on demand.
- **Version history** (note menu) — opens a list of every saved snapshot for the current note,
  newest first, each with a **Restore** button.

Sybyl also snapshots a note automatically when you open it, throttled to at most once every 10
minutes per note so reopening the same note repeatedly doesn't spam near-duplicates. Snapshots
live in a hidden `.history/<note-name>/` folder inside your vault and are pruned to the 40 most
recent per note.

Restoring is itself reversible: before overwriting anything, Sybyl saves one more snapshot of
whatever was on screen, so you can always step back from a restore too. Deleting a note also
deletes its snapshot history.

### Editing notes outside Sybyl

Notes are plain `.md` files, so you can also edit them in Obsidian, another text editor, or
through a sync tool. Sybyl checks before every save that the file on disk is still the version it
last opened or saved, so it never silently overwrites an outside edit:

- Opening a note always reads it fresh from disk.
- When you switch back to the Sybyl window, the open note is checked. If you have no unsaved
  edits, the outside version simply loads, with a short message saying so.
- If the note changed outside Sybyl while you also had unsaved edits, Sybyl asks which version to
  keep: **Keep my version** or **Load the outside version**. Either way, the version that loses is
  saved to Version history first, so you can still get it back.
- If the note was deleted or moved outside Sybyl while it was open, Sybyl asks whether to
  **Save it again** or **Close it**. Closing keeps your version in the note's `.history/` folder.

## Commands

Open the palette with **Commands** (Ctrl+K) — it needs an active note. Type to filter the list,
then pick a command with the arrow keys and Enter, or with the mouse.

AI-backed commands:

| Command | What it does |
|---|---|
| Start Scene | Generates a scene opening (optionally from a description you give it) |
| Declare Action | Narrates consequences for a declared PC action and optional roll result |
| Ask Oracle | Interprets an oracle question/result in scene context (LLM-driven — distinct from the deterministic Oracle tool in the Toolkit) |
| Interpret Oracle Roll | Narrates the meaning of a raw dice result, using your current selection if you have one |
| Expand Scene | Expands the current scene into a longer prose passage |
| Adventure Seed | Generates a premise/conflict/hook/tone seed, optionally from a theme |
| What Now | Suggests 1-2 neutral complications, without choosing one |
| What Can I Do | Lists exactly 3 concrete next actions, without recommending one |
| Ask the Rules | Answers a rules question, grounded in the note's digested game context or an attached source |
| Generate Character | Generates a character per the ruleset's own creation procedure |
| Digest Source into Game Context | Distills an attached source file into a compact, reusable `game_context` |
| Update Story So Far | Adds the scenes finished since the last update to the note's running summary (see below) |

Structural / non-AI commands:

| Command | What it does |
|---|---|
| Insert Campaign Header | Scaffolds `# Title` + first Session + first Scene |
| New Session Header | Inserts a new `## Session N` break with date/duration/recap |
| Edit Campaign Info | Edits a note's campaign frontmatter fields, including Campaign/One-shot type |
| Insert Scene Template | Inserts a bare scene skeleton for manual, non-AI play |
| Close Scene | End-of-scene review: close or change open threads (also the composer's **Close scene** button) |
| Reading Mode | Show the log as a formatted journal; run again to go back to editing (also the scroll button in the header) |
| Export Story (Markdown or PDF) | Save the log as a journal to read or share, story only or with notation |
| Add Source File | Attaches a PDF/text/markdown source to the note |
| Manage Sources | Lists and removes attached sources |

### Suggested options

What Now and What Can I Do write each option as a note, `(option: Follow the clerk)`. Options are
only suggestions: the AI doesn't read them later, and reading mode and story export leave them out.
To take one, play it: declare the action, or log it as a `=>` consequence.

### Closing a scene

**Close scene** (in the composer, or Close Scene in the palette) opens a short review for the end of
a scene. Each open thread can be kept, closed, or moved to another state you type. Nothing changes
until you confirm, and only what you picked changes: each thread change is logged at the end of
the note (`[Thread:Escape|Open>Closed]`). Tick the box under **Story so far** to also add the scene,
and any earlier ones not summarized yet, to the story so far (one AI request).

### Threads as memory

The AI doesn't read your whole log. What ties its answers to earlier scenes is your **open threads**:
each request includes all of them (the 12 most recent, if there are more), each with the last two
lines tied to it. A line is tied to a thread when it carries the thread's tag:

```
=> The widow hides a letter. [Thread:The Letter|Open]
=> The seal is the Guild's. [#Thread:The Letter]
```

The `#` form only refers to the thread and changes nothing. Sybyl adds it to its own oracle answers,
consequences and interpretations when they touch an open thread. Add it to your own lines when they
matter to one.

After an answer, Sybyl may **suggest** opening a new thread or closing one. The suggestion appears
above the composer: confirm it to log the tag at the end of the note, or dismiss it. Suggestions you
leave there disappear with the next answer. You don't need threads to play: with none open, the AI
works from the scene, recent lines, characters, places and clocks. Facts that aren't open questions ("the bridge is gone")
fit better in an `[N:]` or `[L:]` tag, or in the summary below.

### Story so far

Sybyl reads the end of the log (up to 30 lines of play), the current scene, the characters' state,
the open threads, the elements mentioned recently and any element you name in what you just wrote
(`@ Go back to Jonah` finds `[N:Jonah Reed|hostile]` wherever it is), but not the plot of older scenes. In a long campaign, run **Update Story So
Far** now and then: it summarizes the scenes finished since the last update (every scene before
the one you're in) and merges them into the note's summary. From then on, every AI request
includes that summary. The summary is saved in the note's frontmatter as `story_so_far`, with
`story_so_far_through` recording the last scene it covers. See and edit it in the **Info** tab or
Edit Campaign Info. **Close scene** can run the same update, taking in the scene you're closing; lines
you add to that scene afterwards aren't picked up. Clearing it makes the next update start again from the first scene.

Every AI-backed command can be **cancelled** mid-flight (the Cancel button in the status message at the top right of the editor) and the
most recent one can be **regenerated** — re-run with the identical request, swapping its output
in place — as long as the note hasn't changed at that spot since.

Responses **stream in** as they're written: the text appears in the note while it's being
generated, and you can keep typing elsewhere in the note meanwhile. Until it finishes, that text
is provisional. It isn't saved, it isn't an undo step, and cancelling (or an error) removes it.
Once finished, the whole result is a single change that one Ctrl+Z undoes. Commands whose result
doesn't go into the note (Digest Source, for one) show their progress in the status message
instead. With a local model that thinks before answering, nothing appears until the thinking is
done.

When a generation finishes, the status message shows its **token usage**, for example
`Tokens: 5,212 in (5,000 cached) · 180 out`. "In" is the whole prompt you sent: rules, game
context, sources and recent log. The cached part is billed at a fraction of the normal price
(Anthropic, OpenAI and Gemini all cache repeated prompts). "Out" includes any thinking the model
did. Sybyl shows tokens, not prices, because prices differ by model and change over time. Check
your provider's pricing page to convert. Some OpenAI-compatible servers don't report usage, and
then only "done." appears.

**Ask the Rules** and **Generate Character** prefer an already-digested `game_context` over
re-reading a raw file: run **Digest Source into Game Context** once per source, and every
subsequent request reuses that instead of re-uploading the file.

**Import Note** lives in the sidebar, and **Export note file**, **Save snapshot** and **Version history**
in the [note menu](#the-editor), not the command palette, since they aren't about generating text into the current cursor
position. The **Toolkit**, **Dashboard** and **Info** panels live in the
[side panel](#the-side-panel) for the same reason. The most common play commands are also one
keystroke away in the [composer](#playing-the-composer).

## The Toolkit

Click **Toolkit** in the command bar (no note required) to open the side panel's Toolkit tab: a
set of offline, deterministic tools — none of them call an AI provider:

- **Dice** — full expression roller (`2d6+2`, `4d6kh3`, exploding `d6!`, dice-pool
  successes/failures) plus one-tap quick buttons for d4–d20/d%. Also: minimum and maximum per
  die (`4d6min3`, `4d6max3`), compounding (`2d6!!`, where re-rolls add onto the same die), and
  re-rolls (`d6r` re-rolls 1s until something else comes up, `d6ro` re-rolls once,
  `4d10r<=3` re-rolls anything 3 or under). Modifiers can be written in any order; they're
  applied in the notation's standard order. Also: penetrating dice (`2d6!p`, each re-roll counts
  one less), unique results (`2d10u`), critical marks (`2d20cs`, `d20cf`), sorting (`4d6s`,
  `4d6sd`), dropping both ends (`4d10dh1dl2`), arithmetic (`(1d6+2)*3`, `2d10/d20`, `3d(2*6)`),
  and group rolls: `{d8!, d6!}kh1` keeps the higher of a Savage Worlds trait die and Wild Die,
  `{3d20+5}>40` counts the sub-rolls that beat 40.
- **Oracle** — a neutral Yes/No oracle: pick a likelihood (Impossible 5% … Certain 95%) and it
  rolls 1d100 under it. The answer reads "Yes, and…", "Yes, but…", "No, but…" or "No, and…", and
  the outer tenth of each side is exceptional. It follows no particular game's procedure; to use
  your game's own oracle, see [Using another oracle system](#using-another-oracle-system).
- **Cards** — standard 52-card or full Tarot deck with a draw/discard pile that auto-reshuffles
  when empty; Tarot reversals are decided per draw. Each note keeps its own deck, saved in a hidden
  `.deck-state/` folder in your vault, so a campaign's shuffle is still there after a restart.
  With no note open, the deck lasts for the session only.
- **Custom Deck** — draws images from `<vault>/decks/<name>/` (any folder of image files you add
  yourself). Preview-only — there's no Lonelog notation for an image, so draws can't be inserted.
  Like the card deck, each note keeps its own shuffle across restarts; if you add or remove images
  in the folder, the note starts a fresh shuffle.
- **Words** — 8 categories of curated word generators (noun, verb, adjective, job, town name,
  etc.) for quick naming.
- **Cut-up** — the Burroughs cut-up technique: shuffles a block of text word-by-word or
  line-by-line. Text can be typed directly or loaded from an existing table file.
- **Tables** — rolls on custom random tables you author yourself as plain `.md`/`.txt` files in
  `<vault>/tables/`, one entry per line (optionally weighted with a trailing `^N`). It also lists
  the tables defined in the open note, Lonelog style: `tbl: Forest Encounter (d6)` followed by
  indented numbered entries (`  1-2: Nothing`, `  3: Tracks`…, and `d66` works), or a list such as
  `tbl: Mood [Tense, Hopeful, Uncanny]`. A table with a die is rolled with it; one without is
  picked from at random.
- **History** — every roll, draw and result from this session, newest first, with the tool and
  the time, so nothing is lost just because you didn't insert it right away. Keeps the last 200;
  **Clear** empties it, and it starts fresh each time you open the app. Custom Deck draws are
  listed by file name, without an Insert button.

Every result has its own **Insert** button, which inserts at the editor cursor and is disabled
(not hidden) when no note is open. Results are written as Lonelog lines, ready for the log:

| Tool | Inserts |
|---|---|
| Dice | `d: 2d6+3=12` (add `-> outcome` if the roll decides something) |
| Oracle | `d: Oracle (50/50) d100=40 vs 50 -> Yes, but...` |
| Cards | `tbl: draw=Qs` and the deck's state, `[Deck:Standard|×51|out:+Qs]`; Reshuffle gives `[Deck:Standard|×52|out:none]` |
| Words | `tbl: Noun -> lantern` |
| Tables | `tbl: Forest Encounter d6=5 -> Traveler on the road`, or `tbl: Loot -> A broken sword` for a weighted file table |

### Using another oracle system

Sybyl doesn't build in any particular game's oracle procedure. Everything a system such as Mythic
Game Master Emulator needs can be done with the general tools and plain Lonelog notation, using
the tables from your own copy of the game:

| You need | Do it with |
|---|---|
| A fate question | Ask it (`? Is the door locked?`), roll with the composer (`d: Fate d100`) or the Toolkit's Dice tab, look the roll up in your game's chart, and log the answer (`-> Yes`) |
| A running value such as a chaos factor | A timer tag, `[Timer:Chaos 5]`. The Dashboard's **−**/**+** adjust it, and the AI sees its value with the rest of the scene |
| A scene check against that value | `d: Scene check d10 vs 5`; the composer rolls it, and you log what it means |
| Event, meaning or other tables | Your own table files in `<vault>/tables/`, or a table written in the note (`tbl: Name (d6)` with numbered entries), rolled from the Toolkit's Tables tab |
| Lists of threads and characters | `[Thread:]` and `[N:]` tags. The Dashboard lists the threads, and **Close scene** reviews them at the end of a scene |

## Sources and rules grounding

If your ruleset or setting lives in a PDF or text file:

1. **Add Source File** attaches it to the current note.
2. **Digest Source into Game Context** distills it once into a compact reference stored in the
   note's frontmatter — reused on every future request without re-reading the file.
3. **Ask the Rules** and **Generate Character** ground their answers in that digest (falling back
   to the raw attached source if nothing's been digested yet).
4. **Manage Sources** lists and removes attached files at any point.

## Search and navigation

- **Search** (Ctrl+O) opens a full-text switcher across the whole vault — it matches filename and
  PC name first, then falls back to the note body, then the digested game context, showing a
  highlighted snippet for body/context matches.
- **Commands** (Ctrl+K) opens the command palette described above.

## Settings and providers

Settings holds the active provider, a default max-output-tokens cap, and per-provider
configuration for Claude (Anthropic), OpenAI, Gemini, and Ollama:

- Each provider has a **Get API key ↗** link straight to its console/dashboard (Ollama links to
  its website instead, since it has no key page).
- **API keys are stored in the OS keychain** (Windows Credential Manager / macOS Keychain / Linux
  Secret Service) — never in plain text settings.
- **Refresh** next to each Model field fetches that provider's currently available models; the
  model you have configured is always kept selectable even before refreshing, or if it's since
  fallen out of the provider's list.
- Ollama only needs a base URL (defaults to a local install) — no key.
- On Android there's no OS keychain backend, so keys are kept in the app's private settings
  storage instead.

**Per-note overrides.** A note's YAML frontmatter can override the Settings defaults for that note
only: `provider:` (`anthropic`, `openai`, `gemini`, or `ollama`), `model:`, `temperature:`, and
`language:` (the response language). Edit the `.md` file in another editor to set them, since the
in-app editor doesn't show frontmatter.

Newer Claude models (Opus 4.7 and later, Sonnet 5 and later, Fable) don't accept a temperature,
so Sybyl leaves it out for them and the temperature setting has no effect. Those models also
think before answering, and that thinking counts against the max output tokens. If a request
fails with "ran out of output tokens", raise that setting.

## Import and export

**Import** (sidebar) copies an external `.md` file into the vault as a new note. **Export note
file…** (note menu) writes the current note out to any location you pick,
frontmatter included.

**Export story…** (note menu, or **Export Story** in the palette) turns the log into a journal to
read or share, laid out like [reading mode](#reading-mode). Pick:

- **Format**: **PDF** (an A5 book with a title page, sessions and scenes as chapters, and page
  numbers) or **Markdown** (a clean `.md` file without frontmatter, which any Markdown app can
  display or convert).
- **Content**: **Story only** or **With notation**, the same choice as in reading mode. Notation lines
  are set as code blocks: a monospaced, shaded box in the PDF, a fenced block in Markdown, one for
  each run of beats and tags.

The note itself is never changed.

## Themes

The sun/moon icon in the header toggles between dark and light. Both keep the same violet
accent identity; only the background/border/text neutrals change.

## Mobile (Android)

Sybyl runs on Android with a few differences from desktop:

- There's no vault folder picker on Android (the underlying dialog plugin has no folder-picker
  implementation there at all) — the vault auto-initializes inside the app's own private storage
  on first launch, and the "Change vault" button is hidden.
- On narrow screens, the sidebar becomes an off-canvas panel (hamburger button, top-left) and the
  command-bar actions collapse behind a **⋯** button that opens a button-board menu instead of
  wrapping onto extra rows. The side panel becomes a bottom sheet.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+K | Open Command Palette |
| Ctrl+O | Open Search (full-text file switcher) |
| Ctrl+J | Jump to the play composer |
| Ctrl+B | Bold selection |
| Ctrl+I | Italic selection |
| Ctrl+E | Code selection |
| Ctrl+1 – Ctrl+6 | Set the line's heading level (again to remove it) |
| Ctrl+0 | Turn the line back into plain text |

## Troubleshooting

- **"Provider returned an empty response."** — usually a local reasoning model (e.g. an Ollama
  model like `qwen3.5`) spending its whole output-token budget on hidden "thinking" before the
  visible answer. Raise **Default max output tokens** in Settings.
- **A frontmatter edit doesn't seem to have saved.** — the editor deliberately never renders
  frontmatter. Check the [Campaign Info panel](#campaign-info-panel) rather than the note body.
- **Ask the Rules / Generate Character keep asking to pick a source.** — run **Digest Source into
  Game Context** once first; both commands prefer the digest and only fall back to a raw source
  pick when nothing's been digested yet.
- **"You switched notes while generating, so the result was discarded."** — a generation's
  output only ever goes into the note it was started from. If you open a different note while it's
  still running, the result is dropped rather than inserted into the wrong note; switch back and
  run the command again.
