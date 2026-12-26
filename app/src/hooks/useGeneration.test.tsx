// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { appendLogLine } from "../lib/composer";
import { docWithoutLiveOutput, liveSpanField } from "../lib/liveOutput";
import { DEFAULT_SETTINGS } from "../lib/settings";
import { GenerationRequest } from "../lib/types";
import { ActiveNote } from "./useActiveNote";

const generate = vi.hoisted(() => vi.fn());
vi.mock("../lib/providers", () => ({ getProvider: () => ({ generate }) }));

import { Generation, useGeneration } from "./useGeneration";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setup(log: string) {
  const view = new EditorView({ state: EditorState.create({ doc: log, extensions: [liveSpanField] }), parent: document.body });
  const file = { path: "/v/a.md", name: "a.md", fm: {}, body: log };
  const note = {
    activeFile: file,
    activeFileRef: { current: file },
    editorViewRef: { current: view },
    noteEpoch: 0,
    currentDoc: () => docWithoutLiveOutput(view.state)
  } as unknown as ActiveNote;
  note.insertFormatted = ((text: string) => {
    const from = view.state.doc.length;
    view.dispatch({ changes: { from, insert: text } });
    return { from, to: from + text.length };
  }) as ActiveNote["insertFormatted"];
  note.replaceFormatted = ((text: string, range: { from: number; to: number }) => {
    view.dispatch({ changes: { ...range, insert: text } });
    return { from: range.from, to: range.from + text.length };
  }) as ActiveNote["replaceFormatted"];
  const status = { status: "", showStatus: vi.fn(), flashStatus: vi.fn(), dismissStatus: vi.fn() };

  let generation!: Generation;
  function Host() {
    generation = useGeneration({ settings: DEFAULT_SETTINGS, note, status });
    return null;
  }
  act(() => createRoot(document.createElement("div")).render(<Host />));
  return { view, generation: () => generation };
}

it("strips and offers thread proposals, and regenerates without reading the old answer", async () => {
  const log = "[N:Jonah|hostile]\n" + "filler\n".repeat(80) + "=> She hides a letter. [Thread:The Letter|Open]\n";
  const { view, generation } = setup(log);

  generate.mockResolvedValueOnce({ text: "=> The clerk flees. [#Thread:the letter]\nTHREAD OPEN: Who is the clerk?" });
  await act(async () => {
    await generation().runGeneration({ userMessage: "PC action: Ask", playerText: "Ask Jonah", format: (t) => t, placement: "end-of-note", trackThreads: true });
  });
  expect(view.state.doc.toString()).toBe(`${log}=> The clerk flees. [#Thread:The Letter]`);
  expect(generation().threadProposals).toEqual([{ action: "open", name: "Who is the clerk?" }]);

  generate.mockResolvedValueOnce({ text: "=> The clerk laughs." });
  await act(async () => generation().regenerateLast());
  const request = generate.mock.calls[1][0] as GenerationRequest;
  expect(request.userMessage).toContain("NPCs: [N:Jonah|hostile]");
  expect(request.userMessage).toContain("She hides a letter.");
  expect(request.userMessage).not.toContain("The clerk flees");
  expect(view.state.doc.toString()).toBe(`${log}=> The clerk laughs.`);
  expect(generation().threadProposals).toEqual([]);
});

const fenced = (text: string, insideCodeBlock: boolean) => (insideCodeBlock ? text : `\`\`\`\n${text}\n\`\`\``);
const run = (generation: Generation) =>
  generation.runGeneration({ userMessage: "PC action: Ask", format: fenced, placement: "end-of-note", trackThreads: true });

it("regenerates in place after a line was logged into the output's block, keeping that line", async () => {
  const log = "=> She hides a letter. [Thread:The Letter|Open]\n";
  const { view, generation } = setup(log);
  generate.mockResolvedValueOnce({ text: "=> It was forged.\nTHREAD CLOSE: The Letter" });
  await act(async () => void (await run(generation())));

  const tag = "[Thread:The Letter|Open>Closed]";
  const change = appendLogLine(view.state.doc.toString(), tag, true);
  view.dispatch({ changes: change, selection: { anchor: change.from + change.insert.length } });
  expect(view.state.doc.toString()).toBe(`${log}\`\`\`\n=> It was forged.\n${tag}\n\`\`\``);

  for (const text of ["=> It was real.", "=> It burns."]) {
    generate.mockResolvedValueOnce({ text });
    await act(async () => generation().regenerateLast());
    expect((generate.mock.lastCall![0] as GenerationRequest).userMessage).not.toContain("forged");
    expect(view.state.doc.toString()).toBe(`${log}\`\`\`\n${text}\n${tag}\n\`\`\``);
  }
});

it("gives output at the end its own block even when the cursor is inside the last one", async () => {
  const log = "```\n=> Rain.\n```";
  const { view, generation } = setup(log);
  view.dispatch({ selection: { anchor: 6 } });
  generate.mockResolvedValueOnce({ text: "=> Bells." });
  await act(async () => void (await run(generation())));
  expect(view.state.doc.toString()).toBe(`${log}\`\`\`\n=> Bells.\n\`\`\``);
});
