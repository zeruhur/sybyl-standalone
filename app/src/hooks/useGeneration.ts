import { useEffect, useRef, useState } from "react";
import { buildRequest, buildSystemPrompt } from "../lib/promptBuilder";
import { getProvider } from "../lib/providers";
import { EditorView } from "@codemirror/view";
import { InsertedRange, isInsideCodeBlock, Placement } from "../lib/editorUtils";
import { LiveOutput } from "../lib/liveOutput";
import { batched, doneStatus } from "../lib/generation";
import { openThreads, readThreadOutput, threadInstructions, ThreadProposal } from "../lib/lonelog/threads";
import { GenerationRequest, NoteFrontMatter, ProviderID, SybylSettings, VaultFile } from "../lib/types";
import { ActiveNote } from "./useActiveNote";
import { errorMessage, StatusApi } from "./useStatus";

type Format = (text: string, insideCodeBlock: boolean) => string;

interface LastGeneration {
  filePath: string;
  userMessage: string;
  format: Format;
  maxOutputTokens: number;
  placement: Placement;
  trackThreads: boolean;
  playerText?: string;
  insertedText: string;
  range: InsertedRange | null;
}

/** Where the last output still is in the note, or null if it was edited since. Lines logged after it
 * (a confirmed thread, a Dashboard change, a roll) join its code block just above the closing
 * fence. They aren't part of the output, so then the range stops before them, and `sharesBlock`
 * says that the new output must leave the closing fence out too. */
function findLastOutput(view: EditorView, last: LastGeneration): { range: InsertedRange; sharesBlock: boolean } | null {
  if (!last.range) return null;
  const { from, to } = last.range;
  if (view.state.sliceDoc(from, to) === last.insertedText) return { range: last.range, sharesBlock: false };
  const open = last.insertedText.replace(CLOSING_FENCE, "");
  if (open === last.insertedText || view.state.sliceDoc(from, from + open.length + 1) !== `${open}\n`) return null;
  return { range: { from, to: from + open.length }, sharesBlock: true };
}

const CLOSING_FENCE = /\n```$/;

export type Generation = ReturnType<typeof useGeneration>;

/** The LLM pipeline shared by every AI-backed command: one generation at a time, streamed into the
 * editor, cancellable, and regenerable in place. */
export function useGeneration(options: { settings: SybylSettings; note: ActiveNote; status: StatusApi }) {
  const { settings, note, status } = options;
  const { activeFileRef, editorViewRef } = note;
  const { showStatus, flashStatus } = status;

  const [loading, setLoading] = useState(false);
  const [lastGeneration, setLastGeneration] = useState<LastGeneration | null>(null);
  // Threads the last answer suggests opening or closing, until the player confirms or dismisses them.
  const [threadProposals, setThreadProposals] = useState<ThreadProposal[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  // A note loaded from disk (opened, reloaded, restored) no longer holds the last output where it was.
  useEffect(() => {
    setLastGeneration(null);
    setThreadProposals([]);
  }, [note.noteEpoch]);

  /** A note's own `provider:` frontmatter overrides the active provider from Settings (and its
   * `model:` overrides the model — see executeGeneration/runRawGeneration). */
  function providerIdFor(fm: NoteFrontMatter): ProviderID {
    return fm.provider ?? settings.activeProvider;
  }

  /** Generation is async and the user can switch notes while waiting; this keeps a result from
   * landing in whichever note happens to be open when it arrives. */
  function stillActive(file: VaultFile): boolean {
    if (activeFileRef.current?.path === file.path) return true;
    flashStatus(`Sybyl: you switched notes while generating, so the result for ${file.name} was discarded.`, 6000);
    return false;
  }

  function reportFailure(error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") {
      flashStatus("Sybyl: cancelled.");
    } else {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  /** Core pipeline: frontmatter+body -> provider -> formatter -> insert (or, for a regenerate,
   * replace the previous output in place). */
  async function executeGeneration(args: {
    file: VaultFile;
    userMessage: string;
    format: Format;
    maxOutputTokens: number;
    placement: Placement;
    trackThreads: boolean;
    playerText?: string;
    replaceRange: InsertedRange | null;
  }) {
    const { file, userMessage, format, maxOutputTokens, placement, trackThreads, playerText, replaceRange } = args;
    let succeeded = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // A regenerate must not read the answer it replaces, or it would carry on from it.
    const doc = note.currentDoc();
    const context = replaceRange ? doc.slice(0, replaceRange.from) + doc.slice(replaceRange.to) : doc;
    const threads = trackThreads ? openThreads(context) : [];
    const readOutput = (text: string, streaming: boolean) =>
      trackThreads ? readThreadOutput(text, threads, context, streaming) : { text, proposals: [] };

    // Judged where the output goes, not where the cursor is: after a logged line the cursor stays
    // inside the note's last block, while the composer's output goes after it.
    const landsInCodeBlock = (view: EditorView) =>
      isInsideCodeBlock(view, replaceRange?.from ?? (placement === "end-of-note" ? view.state.doc.length : undefined));

    // Streamed output is written into the editor as it arrives, re-formatted whole each time (the
    // formatters work on the full response: fences, line prefixes, oracle parsing). Updates are
    // batched, since every write re-renders the editor.
    let live: LiveOutput | null = null;
    let insideCodeBlock = false;
    const stream = batched((textSoFar: string) => {
      const view = editorViewRef.current;
      if (!view || activeFileRef.current?.path !== file.path) return;
      const text = readOutput(textSoFar, true).text;
      if (!live) {
        // Where the output starts is decided by the cursor when the first text arrives.
        insideCodeBlock = landsInCodeBlock(view);
        const formatted = format(text, insideCodeBlock);
        live = replaceRange ? LiveOutput.replace(view, replaceRange, formatted) : LiveOutput.insert(view, placement, formatted);
      } else {
        live.write(view, format(text, insideCodeBlock));
      }
    });

    setLoading(true);
    setThreadProposals([]);
    showStatus("Sybyl: generating...");
    try {
      const provider = getProvider(settings, providerIdFor(file.fm));
      const message = trackThreads ? `${userMessage}\n\n${threadInstructions(threads)}` : userMessage;
      const request: GenerationRequest = {
        ...buildRequest(file.fm, message, settings, maxOutputTokens, context, playerText),
        model: file.fm.model
      };
      const response = await provider.generate(request, controller.signal, stream.push);
      stream.stop();
      if (!stillActive(file)) return false;
      const view = editorViewRef.current;
      if (!live) insideCodeBlock = view ? landsInCodeBlock(view) : false;
      const output = readOutput(response.text, false);
      const formatted = format(output.text, insideCodeBlock);
      // Commit swaps the streamed text for the final output as one undoable change. Without a live
      // span (nothing streamed, or the editor was remounted mid-stream) it's a plain insert.
      const committed = live && view ? (live as LiveOutput).commit(view, formatted) : null;
      const range =
        committed ??
        (replaceRange ? note.replaceFormatted(formatted, replaceRange) : note.insertFormatted(formatted, placement));
      setLastGeneration({ filePath: file.path, userMessage, format, maxOutputTokens, placement, trackThreads, playerText, insertedText: formatted, range });
      setThreadProposals(output.proposals);
      flashStatus(doneStatus(response), 7000);
      succeeded = true;
    } catch (error) {
      stream.stop();
      const view = editorViewRef.current;
      if (live && view) (live as LiveOutput).cancel(view);
      reportFailure(error);
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
    return succeeded;
  }

  /** Resolves true only if the generation completed and its output was inserted. */
  async function runGeneration(opts: {
    userMessage: string;
    format: Format;
    maxOutputTokens?: number;
    placement?: Placement;
    /** For answers that move the story: ties them to the open threads and collects the threads they
     * suggest opening or closing (lib/lonelog/threads.ts). */
    trackThreads?: boolean;
    /** What the player wrote, so that the elements it names reach the model (see buildRequest). */
    playerText?: string;
  }): Promise<boolean> {
    const file = activeFileRef.current;
    if (!file) return false;
    const { userMessage, format, maxOutputTokens = settings.defaultMaxOutputTokens, placement = "cursor", trackThreads = false, playerText } = opts;
    return executeGeneration({ file, userMessage, format, maxOutputTokens, placement, trackThreads, playerText, replaceRange: null });
  }

  /** Re-sends the last generation's exact request and swaps its output in place for a fresh one.
   * Falls back to inserting fresh (rather than replacing) if the note has changed since, so it can
   * never clobber unrelated edits: it only replaces in place when the text at the tracked range
   * still matches exactly what was inserted last time. Lines logged since then are kept. */
  function regenerateLast() {
    const file = activeFileRef.current;
    const last = lastGeneration;
    if (!file || !last || loading || last.filePath !== file.path) return;
    const view = editorViewRef.current;
    const found = view ? findLastOutput(view, last) : null;
    const format: Format = found?.sharesBlock
      ? (text, insideCodeBlock) => last.format(text, insideCodeBlock).replace(CLOSING_FENCE, "")
      : last.format;
    void executeGeneration({
      file,
      userMessage: last.userMessage,
      format,
      maxOutputTokens: last.maxOutputTokens,
      placement: last.placement,
      trackThreads: last.trackThreads,
      playerText: last.playerText,
      replaceRange: found?.range ?? null
    });
  }

  function dismissThreadProposal(proposal: ThreadProposal) {
    setThreadProposals((current) => current.filter((p) => p !== proposal));
  }

  function cancelGeneration() {
    abortControllerRef.current?.abort();
  }

  /** Sibling to runGeneration for source-grounded commands: skips the Lonelog note-context injection
   * that buildRequest performs, but still resolves the system prompt and attaches resolvedSources. */
  async function runRawGeneration(opts: {
    userMessage: string;
    maxOutputTokens: number;
    resolvedSources: GenerationRequest["resolvedSources"];
    onResult: (text: string) => Promise<void> | void;
  }) {
    const file = activeFileRef.current;
    if (!file) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    // These results don't go into the note as they stream (a digest becomes frontmatter, a
    // character sheet is inserted whole), so progress is shown in the status line instead.
    const progress = batched((textSoFar: string) => {
      showStatus(`Sybyl: generating... ${textSoFar.length.toLocaleString()} characters so far`);
    });

    setLoading(true);
    showStatus("Sybyl: generating...");
    try {
      const provider = getProvider(settings, providerIdFor(file.fm));
      const request: GenerationRequest = {
        systemPrompt: buildSystemPrompt(file.fm),
        userMessage: opts.userMessage,
        resolvedSources: opts.resolvedSources,
        temperature: file.fm.temperature ?? settings.defaultTemperature,
        maxOutputTokens: opts.maxOutputTokens,
        model: file.fm.model
      };
      const response = await provider.generate(request, controller.signal, progress.push).finally(progress.stop);
      if (!stillActive(file)) return;
      await opts.onResult(response.text);
      flashStatus(doneStatus(response), 7000);
    } catch (error) {
      reportFailure(error);
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  }

  return {
    loading,
    canRegenerate: !!lastGeneration && lastGeneration.filePath === note.activeFile?.path,
    providerIdFor,
    runGeneration,
    runRawGeneration,
    regenerateLast,
    threadProposals,
    dismissThreadProposal,
    cancelGeneration
  };
}
