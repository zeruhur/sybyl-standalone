import { PromptField } from "../components/PromptModal";
import { appendLogLine, buildLogLine, buildSpeechLine, ComposerIntent, isLogMode } from "../lib/composer";
import { getSelection, Placement } from "../lib/editorUtils";
import { todayIsoDate } from "../lib/frontmatter";
import { parseLonelogOracleResponse } from "../lib/generation";
import {
  formatAdventureSeed,
  formatAskOracle,
  formatDeclareAction,
  formatExpandScene,
  formatInterpretOracle,
  formatStartScene,
  formatOptions,
  formatSpeak,
  LonelogFormatOptions
} from "../lib/lonelog/formatter";
import { CounterType, newElementTag, threadStateTag } from "../lib/lonelog/tagActions";
import { proposalTag, ThreadProposal } from "../lib/lonelog/threads";
import type { SceneCloseResult } from "../components/CloseSceneModal";
import { buildSummaryPrompt, nextSummaryChunk } from "../lib/lonelog/storySummary";
import { NoteFrontMatter, SybylSettings } from "../lib/types";
import { ActiveNote } from "./useActiveNote";
import { Generation } from "./useGeneration";
import { ModalsApi } from "./useModals";
import { StatusApi } from "./useStatus";

const ASK_ORACLE_FIELDS: PromptField[] = [
  { key: "question", label: "Question" },
  { key: "result", label: "Oracle result", optional: true }
];

const CAMPAIGN_INFO_KEYS = ["title", "player", "ruleset", "genre", "start_date", "tools", "themes", "tone", "notes"] as const;

/** Repeats the system prompt's dialogue rule next to the request: small models miss it otherwise. */
const SPEECH = 'If a character speaks or answers, write their actual words on a separate line: N (Name): "..."';

/** What suggestions may grow from. Threads are one source among several: a log may have none open,
 * and even with some open the best lead can be a character, a place or a clock. */
const GROUNDING =
  "Build each one on something already established, whatever fits best: the latest consequence, a character, a place, an object, a clock, the PC's condition or an open thread. None of these is required, and open threads have no priority over the rest. If little is established yet, build on the current scene, the genre and the game context.";

/** The play commands: the AI-backed ones (oracle, scene, action, interpretation, suggestions) and
 * the note-structure ones (headers, scene template, campaign info), plus the play composer.
 *
 * The play* actions are shared by the command-palette modals and the play composer. The composer
 * appends to the end of the log; the palette keeps inserting at the cursor. */
export function usePlayCommands(options: {
  settings: SybylSettings;
  note: ActiveNote;
  generation: Generation;
  modals: ModalsApi;
  status: StatusApi;
}) {
  const { settings, note, generation, modals, status } = options;
  const { activeFileRef, editorViewRef } = note;
  const { runGeneration } = generation;
  const { openModal, closeModal } = modals;

  function lonelogOpts(noWrap = false): LonelogFormatOptions {
    return { wrapInCodeBlock: !noWrap && (settings.lonelogWrapCodeBlock ?? true), pcName: activeFileRef.current?.fm.pc_name };
  }

  function selectedText(): string {
    const view = editorViewRef.current;
    return view ? getSelection(view) : "";
  }

  async function playAskOracle(question: string, oracleResult: string, placement: Placement = "cursor"): Promise<boolean> {
    const file = activeFileRef.current;
    const message = oracleResult
      ? `Oracle question: ${question}
Oracle result: ${oracleResult}
Interpret this result in the context of the scene. Third person, neutral, 2-3 lines. ${SPEECH}`
      : `Oracle question: ${question}
Oracle mode: ${file?.fm.oracle_mode ?? "yes-no"}
Run the oracle and give the result plus a 1-2 line neutral interpretation. ${SPEECH}`;
    return runGeneration({
      userMessage: message,
      playerText: `${question}\n${oracleResult}`,
      placement,
      trackThreads: true,
      format: (text, insideCodeBlock) => {
        if (oracleResult) {
          return formatAskOracle(question, oracleResult, text, lonelogOpts(insideCodeBlock));
        }
        const parsed = parseLonelogOracleResponse(text);
        return formatAskOracle(question, parsed.result, parsed.interpretation, lonelogOpts(insideCodeBlock));
      }
    });
  }

  async function playStartScene(sceneDesc: string, placement: Placement = "cursor"): Promise<boolean> {
    const counter = activeFileRef.current?.fm.scene_counter ?? 1;
    const anchor = sceneDesc
      ? `the atmosphere and setting of: "${sceneDesc}"`
      : "a fitting location and atmosphere for the story so far, choosing one that follows from what the log has established, or that suits the genre and tone if the story is only beginning";
    const inserted = await runGeneration({
      userMessage: `START SCENE. Generate only: 2-3 lines of third-person past-tense prose describing ${anchor}. Stay consistent with everything the log has established. No dialogue. No PC actions. No additional commentary.`,
      playerText: sceneDesc,
      placement,
      format: (text) => formatStartScene(text, `S${counter}`, sceneDesc, lonelogOpts())
    });
    // A failed or cancelled generation inserted no scene header, so don't burn the number.
    if (inserted && settings.lonelogAutoIncScene) {
      await note.updateActiveFrontmatter({ scene_counter: counter + 1 });
    }
    return inserted;
  }

  async function playDeclareAction(action: string, roll: string, placement: Placement = "cursor"): Promise<boolean> {
    const rollLine = roll ? `
Roll result: ${roll}` : "";
    return runGeneration({
      userMessage: `PC action: ${action}${rollLine}
Describe only the consequences and world reaction. Do not describe the PC's action. ${SPEECH}`,
      playerText: `${action}\n${roll}`,
      placement,
      trackThreads: true,
      format: (text, insideCodeBlock) => formatDeclareAction(action, roll, text, lonelogOpts(insideCodeBlock))
    });
  }

  /** The PC speaks, and whoever hears it answers in direct speech. */
  async function playSpeak(speech: string, roll: string, speaker?: string, placement: Placement = "cursor"): Promise<boolean> {
    const pcLine = buildSpeechLine(speech, speaker);
    const rollLine = roll ? `\nRoll result: ${roll}` : "";
    return runGeneration({
      userMessage: `The PC speaks:
${pcLine}${rollLine}
Write how the characters present answer, in their own words: 1-3 lines, each N (Name): "What they say." Use N (Role) for someone without a name. Add a "=>" line only if something changes beyond the words. If nobody can or will answer, write one "=>" line saying so. Do not repeat or continue what the PC says.`,
      playerText: `${speech}\n${roll}`,
      placement,
      trackThreads: true,
      format: (text, insideCodeBlock) => formatSpeak(pcLine, roll, text, lonelogOpts(insideCodeBlock))
    });
  }

  async function playInterpretOracle(oracle: string, placement: Placement = "below-selection"): Promise<boolean> {
    return runGeneration({
      userMessage: `Interpret this oracle result in the context of the current scene: "${oracle}"
Neutral, third-person, 2-3 lines. No dramatic language. ${SPEECH}`,
      playerText: oracle,
      format: (text, insideCodeBlock) => formatInterpretOracle(text, lonelogOpts(insideCodeBlock)),
      placement,
      trackThreads: true
    });
  }

  function cmdAskOracle() {
    openModal("Ask Oracle", ASK_ORACLE_FIELDS, async (values) => {
      closeModal();
      const question = values.question?.trim();
      if (!question) return;
      await playAskOracle(question, values.result?.trim() ?? "");
    });
  }

  function cmdStartScene() {
    openModal(
      "Start Scene",
      [{ key: "sceneDesc", label: "Scene description", optional: true, placeholder: "Leave blank to let Sybyl set the scene." }],
      async (values) => {
        closeModal();
        await playStartScene(values.sceneDesc?.trim() ?? "");
      }
    );
  }

  function cmdDeclareAction() {
    openModal(
      "Declare Action",
      [
        { key: "action", label: "Action" },
        { key: "roll", label: "Roll result", optional: true, placeholder: "Leave blank if there's no roll to report." }
      ],
      async (values) => {
        if (!values.action) return;
        closeModal();
        await playDeclareAction(values.action, values.roll?.trim() ?? "");
      }
    );
  }

  async function cmdInterpretOracle() {
    const selected = selectedText();
    if (selected) {
      await playInterpretOracle(selected);
      return;
    }
    openModal("Interpret Oracle Result", [{ key: "oracle", label: "Oracle result" }], async (values) => {
      const oracle = values.oracle?.trim();
      if (!oracle) return;
      closeModal();
      await playInterpretOracle(oracle);
    });
  }

  async function cmdExpandScene(placement: Placement = "cursor") {
    return runGeneration({
      placement,
      userMessage: "Expand the current scene into a prose passage. Third person, past tense, 100-150 words. No dialogue. Do not describe the PC's internal thoughts or decisions. Stay strictly within the established scene context.",
      format: (text) => formatExpandScene(text, lonelogOpts()),
      maxOutputTokens: 600
    });
  }

  function cmdAdventureSeed() {
    openModal(
      "Adventure Seed",
      [{ key: "concept", label: "Theme or concept", optional: true, placeholder: "Leave blank for a random seed." }],
      async (values) => {
        closeModal();
        const concept = values.concept?.trim();
        const prompt = `Generate an adventure seed for the current game.

Structure the output as:
- Premise: one sentence describing the situation
- Conflict: the central tension or threat
- Hook: the specific event that pulls the PC in
- Tone: the intended atmosphere

${concept ? `Theme/concept: ${concept}` : "Make it evocative and immediately playable."}
Keep it concise — 4 bullet points, one short sentence each.`;
        await runGeneration({
          userMessage: prompt,
          format: (text, insideCodeBlock) => formatAdventureSeed(text, lonelogOpts(insideCodeBlock)),
          maxOutputTokens: 800
        });
      }
    );
  }

  async function cmdWhatNow(placement: Placement = "cursor") {
    return runGeneration({
      placement,
      userMessage: `Based on the current scene context, suggest 1-2 possible consequences or complications. ${GROUNDING} Present them as neutral options, not as narrative outcomes, one per line, with no symbol prefix. Do not choose between them.`,
      format: (text, insideCodeBlock) => formatOptions(text, lonelogOpts(insideCodeBlock))
    });
  }

  async function cmdWhatCanIDo(placement: Placement = "cursor") {
    return runGeneration({
      placement,
      userMessage: `The player is stuck. Based on the current scene context, suggest exactly 3 concrete actions the PC could take next. ${GROUNDING} Present them as neutral options numbered 1–3, one per line, with no symbol prefix. Do not resolve or narrate any outcome. Do not recommend one over another.`,
      format: (text, insideCodeBlock) => formatOptions(text, lonelogOpts(insideCodeBlock))
    });
  }

  function cmdInsertCampaignHeader() {
    const fm = activeFileRef.current?.fm;
    if (!fm) return;
    const title = fm.title?.trim() || "Untitled Campaign";
    const block = `# ${title}\n\n## Session 1\n*Date: ${todayIsoDate()} | Duration: *\n\n### S1 *Starting scene*\n\n`;
    note.insertFormatted(block, "cursor");
  }

  function cmdNewSessionHeader() {
    openModal(
      "New Session Header",
      [
        { key: "date", label: "Date", defaultValue: todayIsoDate() },
        { key: "duration", label: "Duration", placeholder: "1h30" },
        { key: "recap", label: "Recap", optional: true }
      ],
      async (values) => {
        if (!values.date) return;
        closeModal();
        const sessionNumber = activeFileRef.current?.fm.session_number ?? 1;
        const block = `## Session ${sessionNumber}\n*Date: ${values.date} | Duration: ${values.duration || "-"}*\n\n${values.recap ? `**Recap:** ${values.recap}\n\n` : ""}`;
        note.insertFormatted(block, "cursor");
        await note.updateActiveFrontmatter({ session_number: sessionNumber + 1 });
      }
    );
  }

  function cmdEditCampaignInfo() {
    const fm = activeFileRef.current?.fm;
    if (!fm) return;
    const fields: PromptField[] = [
      { key: "title", label: "Campaign title", optional: true, defaultValue: fm.title },
      { key: "player", label: "Player", optional: true, defaultValue: fm.player },
      { key: "ruleset", label: "Ruleset", optional: true, placeholder: "Ironsworn", defaultValue: fm.ruleset },
      { key: "genre", label: "Genre", optional: true, defaultValue: fm.genre },
      { key: "start_date", label: "Start date", optional: true, defaultValue: fm.start_date },
      { key: "tools", label: "Tools", optional: true, defaultValue: fm.tools },
      { key: "themes", label: "Themes", optional: true, defaultValue: fm.themes },
      { key: "tone", label: "Tone", optional: true, defaultValue: fm.tone },
      { key: "notes", label: "Notes", optional: true, defaultValue: fm.notes },
      {
        key: "session_type",
        label: "Type",
        defaultValue: fm.session_type ?? "campaign",
        options: [
          { value: "campaign", label: "Campaign" },
          { value: "one_shot", label: "One-shot" }
        ]
      },
      {
        key: "story_so_far",
        label: "Story so far",
        optional: true,
        multiline: true,
        defaultValue: fm.story_so_far,
        placeholder: "Written by Update Story So Far, or by hand."
      }
    ];
    openModal("Edit Campaign Info", fields, async (values) => {
      closeModal();
      const patch: Partial<NoteFrontMatter> = {};
      for (const key of CAMPAIGN_INFO_KEYS) {
        patch[key] = values[key]?.trim();
      }
      patch.session_type = values.session_type === "one_shot" ? "one_shot" : "campaign";
      patch.story_so_far = values.story_so_far?.trim() || undefined;
      // An emptied summary starts over from the first scene next time.
      if (!patch.story_so_far) patch.story_so_far_through = undefined;
      await note.updateActiveFrontmatter(patch);
      status.flashStatus("Campaign info updated.");
    });
  }

  function cmdInsertQuickScene() {
    openModal(
      "Insert Scene Template",
      [{ key: "sceneDesc", label: "Scene description", optional: true, placeholder: "Dark alley, midnight" }],
      async (values) => {
        closeModal();
        const sceneDesc = values.sceneDesc?.trim() ?? "";
        const counter = activeFileRef.current?.fm.scene_counter ?? 1;
        // Scene titles are always Heading 3, and the trailing *...* is required by the scene
        // parser/highlighter's regex even with no description to show.
        const header = `### S${counter} *${sceneDesc}*`;
        // Lonelog v1.7 §8.4: a d: line carries its outcome after `->` on the same line; tbl: is the
        // v1.7 beat for content from a table. Fenced like the spec's template when that's on.
        const beats = `@ \nd:  -> \n=> \n\n? \n-> \n=> \n\ntbl:  -> `;
        const block = `${header}\n\n${lonelogOpts().wrapInCodeBlock ? `\`\`\`\n${beats}\n\`\`\`` : beats}\n`;
        note.insertFormatted(block, "cursor");
        if (settings.lonelogAutoIncScene) {
          await note.updateActiveFrontmatter({ scene_counter: counter + 1 });
        }
      }
    );
  }

  /** Applies an end-of-scene review: logs each thread change as one tag per line, then, if asked,
   * adds the scene to the story so far. */
  function applySceneClose(result: SceneCloseResult, sceneLabel?: string) {
    const lines = result.threadChanges.map((c) => threadStateTag(c.name, c.from, c.to));
    if (lines.length === 0) {
      status.flashStatus("Scene closed. No thread changed.");
    } else if (!appendLine(lines.join("\n"))) {
      return;
    } else {
      status.flashStatus(`Scene closed: ${lines.length} thread${lines.length === 1 ? "" : "s"} updated.`);
    }
    // After the thread tags, so the summary reads how the scene ended.
    if (result.updateStory) void cmdUpdateStorySoFar(sceneLabel);
  }

  /** Extends the story-so-far summary with the scenes closed since it was last updated (every scene
   * before the current one, plus `closedScene`). Sent as a raw generation: the summary prompt carries the log itself. */
  async function cmdUpdateStorySoFar(closedScene?: string) {
    const file = activeFileRef.current;
    if (!file) return;
    const chunk = nextSummaryChunk(note.currentDoc(), file.fm.story_so_far_through, closedScene);
    if (!chunk) {
      status.flashStatus("Sybyl: no finished scenes to add yet. A scene counts as finished once the next one starts.", 6000);
      return;
    }
    await generation.runRawGeneration({
      userMessage: buildSummaryPrompt(chunk, file.fm.story_so_far),
      maxOutputTokens: 1200,
      resolvedSources: [],
      onResult: (text) => note.updateActiveFrontmatter({ story_so_far: text.trim(), story_so_far_through: chunk.throughLabel })
    });
  }

  /** Adds a line to the end of the log, joining the code block the log ends in (see
   * appendLogLine). Used by the composer's log modes and the Dashboard; no AI call. */
  function appendLine(line: string): boolean {
    const view = editorViewRef.current;
    if (!activeFileRef.current || !view || generation.loading) return false;
    const change = appendLogLine(note.currentDoc(), line, lonelogOpts().wrapInCodeBlock);
    // Cursor after the new line, scrolled into view; focus stays where it was (composer, Dashboard).
    view.dispatch({ changes: change, selection: { anchor: change.from + change.insert.length }, scrollIntoView: true });
    note.syncFromView(view);
    return true;
  }

  /** Logs a thread change the last answer suggested, once the player confirms it. */
  function acceptThreadProposal(proposal: ThreadProposal) {
    // Checked again: the log may have changed since the answer came in.
    const tag = proposalTag(proposal, note.currentDoc());
    if (!tag) status.flashStatus(`Sybyl: nothing to change, "${proposal.name}" is already ${proposal.action === "open" ? "a thread" : "closed"}.`);
    else if (!appendLine(tag)) return;
    generation.dismissThreadProposal(proposal);
  }

  /** Composer `d:`/`tbl:`/`=>` lines: logged as written (a `d:`/`tbl:` dice expression without a
   * result is rolled first). */
  function logComposerLine(intent: ComposerIntent): boolean {
    return appendLine(buildLogLine(intent));
  }

  /** Asks for a new thread, clock, track or timer, then logs its opening tag. */
  function cmdNewElement(type: CounterType | "Thread") {
    const fields: PromptField[] = [{ key: "name", label: "Name" }];
    if (type === "Clock" || type === "Track") fields.push({ key: "size", label: "Segments", defaultValue: type === "Clock" ? "6" : "8" });
    if (type === "Timer") fields.push({ key: "size", label: "Starts at", defaultValue: "3" });
    openModal(`New ${type.toLowerCase()}`, fields, (values) => {
      const tag = newElementTag(type, values.name ?? "", values.size === undefined ? undefined : Number(values.size));
      if (!tag) {
        status.flashStatus(type === "Thread" ? "Sybyl: a thread needs a name." : `Sybyl: a ${type.toLowerCase()} needs a name and a whole-number size.`);
        return;
      }
      closeModal();
      appendLine(tag);
    });
  }

  /** The play composer appends to the end of the log (it's the "next line" of play); only a blank
   * Interpret works on the editor selection, and so inserts below it like the palette command. */
  async function handleComposerSubmit(intent: ComposerIntent): Promise<boolean> {
    if (!activeFileRef.current || generation.loading) return false;
    if (isLogMode(intent.mode)) return logComposerLine(intent);
    switch (intent.mode) {
      case "oracle":
        return playAskOracle(intent.text, intent.detail, "end-of-note");
      case "action":
        return playDeclareAction(intent.text, intent.detail, "end-of-note");
      case "speak":
        return playSpeak(intent.text, intent.detail, intent.speaker, "end-of-note");
      case "scene":
        return playStartScene(intent.text, "end-of-note");
      case "interpret": {
        if (intent.text) return playInterpretOracle(intent.text, "end-of-note");
        const selected = selectedText();
        return selected ? playInterpretOracle(selected) : false;
      }
      default:
        return false;
    }
  }

  return {
    cmdAskOracle,
    cmdStartScene,
    cmdDeclareAction,
    cmdInterpretOracle,
    cmdExpandScene,
    cmdAdventureSeed,
    cmdWhatNow,
    cmdWhatCanIDo,
    cmdInsertCampaignHeader,
    cmdNewSessionHeader,
    cmdEditCampaignInfo,
    cmdInsertQuickScene,
    cmdNewElement,
    cmdUpdateStorySoFar,
    applySceneClose,
    appendLine,
    acceptThreadProposal,
    handleComposerSubmit,
    hasSelection: () => selectedText() !== ""
  };
}
