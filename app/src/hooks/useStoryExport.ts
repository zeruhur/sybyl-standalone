import { save } from "@tauri-apps/plugin-dialog";
import { writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { buildStory, StoryMode } from "../lib/lonelog/story";
import { storyToMarkdown } from "../lib/lonelog/storyMarkdown";
import { renderStoryPdf } from "../lib/lonelog/storyPdf";
import { ActiveNote } from "./useActiveNote";
import { ModalsApi } from "./useModals";
import { errorMessage, StatusApi } from "./useStatus";

/** The open note's name for titles and file names. */
export function noteTitle(file: { name: string; fm: { pc_name?: string } }): string {
  return file.fm.pc_name || file.name.replace(/\.md$/i, "");
}

/** Export Story: the log as a readable journal, Markdown or PDF, story only or with notation.
 * (The note menu's plain Export writes the note file itself.) */
export function useStoryExport(options: { note: ActiveNote; modals: ModalsApi; status: StatusApi }) {
  const { note, modals, status } = options;

  async function writeStory(format: "md" | "pdf", mode: StoryMode) {
    const file = note.activeFileRef.current;
    if (!file) return;
    const base = file.name.replace(/\.md$/i, "");
    const target = await save({
      defaultPath: `${base}-story.${format}`,
      filters: format === "pdf" ? [{ name: "PDF", extensions: ["pdf"] }] : [{ name: "Markdown", extensions: ["md", "markdown"] }]
    });
    if (!target) return;
    const doc = buildStory(note.currentDoc(), file.fm, noteTitle(file), mode);
    try {
      if (format === "pdf") {
        status.showStatus("Building the PDF...");
        await writeFile(target, await renderStoryPdf(doc));
      } else {
        await writeTextFile(target, storyToMarkdown(doc));
      }
      status.flashStatus(`Story exported to ${target}`);
    } catch (error) {
      status.flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  function exportStory() {
    if (!note.activeFileRef.current) return;
    modals.openModal(
      "Export story",
      [
        {
          key: "format",
          label: "Format",
          defaultValue: "pdf",
          options: [
            { value: "pdf", label: "PDF" },
            { value: "md", label: "Markdown" }
          ]
        },
        {
          key: "mode",
          label: "Content",
          defaultValue: "story",
          options: [
            { value: "story", label: "Story only (prose, actions, consequences)" },
            { value: "notation", label: "With notation (every roll, question and tag)" }
          ]
        }
      ],
      (values) => {
        modals.closeModal();
        void writeStory(values.format === "md" ? "md" : "pdf", values.mode === "notation" ? "notation" : "story");
      }
    );
  }

  return { exportStory };
}
