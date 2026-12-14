import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  checkExternalChange,
  createVaultFile,
  deleteVaultFile,
  exportNoteTo,
  ExternalChangeError,
  importNoteFile,
  openVaultFile,
  pickVaultFolder,
  readVaultFile,
  writeVaultFile
} from "../lib/vault";
import { deleteSnapshots, listSnapshots, maybeAutoSnapshot, saveSnapshot, Snapshot } from "../lib/history";
import { deleteDeckState } from "../lib/toolkit/deckState";
import { compileFrontmatter, todayIsoDate } from "../lib/frontmatter";
import { SAMPLE_CAMPAIGN_BODY, SAMPLE_FILE_NAME, sampleCampaignFrontmatter } from "../lib/sampleCampaign";
import { insertAt, InsertedRange, Placement } from "../lib/editorUtils";
import { docWithoutLiveOutput } from "../lib/liveOutput";
import { NoteFrontMatter, SessionType, SybylSettings, VaultFile } from "../lib/types";
import { errorMessage, StatusApi } from "./useStatus";
import { VaultState } from "./useVaultState";

/** A note that changed on disk outside Sybyl while Sybyl had its own changes to write. */
export interface NoteConflict {
  /** Sybyl's side as of the last attempted write. While the note is still open, the live editor
   * state supersedes it at resolution time (see conflictMine). */
  mine: VaultFile;
  /** The note as it is on disk, or null if it was deleted outside Sybyl. */
  disk: VaultFile | null;
}

export type ActiveNote = ReturnType<typeof useActiveNote>;

/** The open note: its editor content, debounced autosave through the outside-edit guard, the
 * conflict dialog, version history, and the note-level actions (new, import, export, delete,
 * change vault). */
export function useActiveNote(options: {
  vault: VaultState;
  settings: SybylSettings;
  status: StatusApi;
  /** Called whenever a note is opened (e.g. to close the mobile sidebar). */
  onSelect?: () => void;
}) {
  const { vault, settings, status, onSelect } = options;
  const { vaultPath, setVaultPath, setFiles, refreshFiles } = vault;
  const { flashStatus } = status;

  const [activeFile, setActiveFile] = useState<VaultFile | null>(null);
  const [body, setBody] = useState("");
  const [conflict, setConflict] = useState<NoteConflict | null>(null);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Goes up whenever the editor content is replaced from disk (open, reload, restore, close), so
  // state tied to the previous content (e.g. the last generation's range) can be reset.
  const [noteEpoch, setNoteEpoch] = useState(0);

  const editorViewRef = useRef<EditorView | null>(null);
  const activeFileRef = useRef<VaultFile | null>(null);
  activeFileRef.current = activeFile;
  const saveTimer = useRef<number | undefined>(undefined);
  const pendingSaveRef = useRef<{ file: VaultFile; body: string } | null>(null);
  const conflictRef = useRef<NoteConflict | null>(null);
  const selectSeq = useRef(0);

  function setActive(file: VaultFile | null) {
    setActiveFile(file);
    activeFileRef.current = file;
  }

  /** Loads `file`'s content into the editor as the open note. */
  function loadNote(file: VaultFile) {
    setActive(file);
    setBody(file.body);
    setNoteEpoch((n) => n + 1);
  }

  function closeNote() {
    setActive(null);
    setBody("");
    setNoteEpoch((n) => n + 1);
  }

  /** The open note's body as the editor holds it, minus any output still streaming in (that's
   * provisional until committed; see lib/liveOutput.ts). */
  function currentDoc(): string {
    const view = editorViewRef.current;
    return view ? docWithoutLiveOutput(view.state) : body;
  }

  /** Puts `file` in memory as the open note's current state (if it's still the open note) and in
   * the sidebar list. With `loadBody`, also replaces the editor content. */
  function applyFileState(file: VaultFile, loadBody = false) {
    if (activeFileRef.current?.path === file.path) {
      if (loadBody) loadNote(file);
      else setActive(file);
    }
    setFiles((prev) => prev.map((f) => (f.path === file.path ? file : f)));
  }

  async function selectFile(file: VaultFile) {
    onSelect?.();
    if (file.path === activeFileRef.current?.path) return;
    void flushPendingSave();
    // The sidebar's copy was read when the vault list last loaded and may be stale if the note was
    // edited outside Sybyl since, so open it fresh. This read is also the baseline the autosave
    // guard compares against.
    const seq = ++selectSeq.current;
    let fresh: VaultFile;
    try {
      fresh = await openVaultFile(file.path);
    } catch {
      flashStatus(`Sybyl: ${file.name} is no longer on disk.`);
      if (vaultPath) void refreshFiles(vaultPath);
      return;
    }
    if (seq !== selectSeq.current) return;
    loadNote(fresh);
    setFiles((prev) => prev.map((f) => (f.path === fresh.path ? fresh : f)));
    if (vaultPath) void maybeAutoSnapshot(vaultPath, fresh);
  }

  function raiseConflict(mine: VaultFile, disk: VaultFile | null) {
    conflictRef.current = { mine, disk };
    setConflict(conflictRef.current);
  }

  /** Writes a note through the external-change guard. If the note changed outside Sybyl, opens the
   * conflict dialog with `file` as the user's side and returns false. While that dialog is open for
   * the note, writes only update the user's side, so autosave can't keep re-raising it. Other
   * errors propagate. */
  async function writeGuarded(file: VaultFile): Promise<boolean> {
    if (conflictRef.current?.mine.path === file.path) {
      raiseConflict(file, conflictRef.current.disk);
      return false;
    }
    try {
      await writeVaultFile(file.path, file.fm, file.body);
      return true;
    } catch (error) {
      if (error instanceof ExternalChangeError) {
        raiseConflict(file, error.disk);
        return false;
      }
      throw error;
    }
  }

  /** Writes the pending debounced body save (if any) right now. Called by the debounce timer and
   * before switching notes, so an edit made less than 500ms before a switch isn't dropped. */
  const flushPendingSave = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (!pending) return;
    // Prefer the live in-memory file while it's still active — its frontmatter may have been
    // patched since the save was scheduled (e.g. a scene_counter bump) — and fall back to the
    // copy captured at schedule time once the user has moved on to another note.
    const live = activeFileRef.current;
    const base = live && live.path === pending.file.path ? live : pending.file;
    const nextFm: NoteFrontMatter = { ...base.fm, ...compileFrontmatter(pending.body, settings.lonelogContextDepth) };
    const updated: VaultFile = { ...base, fm: nextFm, body: pending.body };
    // In memory first, so if the write hits a conflict the user's side already holds this edit.
    applyFileState(updated);
    try {
      await writeGuarded(updated);
    } catch (error) {
      flashStatus(`Sybyl error: couldn't save ${updated.name}: ${errorMessage(error)}`);
    }
    // applyFileState/writeGuarded only touch refs and state setters, so this render's copies are safe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.lonelogContextDepth]);

  const persistBody = useCallback((file: VaultFile, nextBody: string) => {
    if (pendingSaveRef.current && pendingSaveRef.current.file.path !== file.path) {
      void flushPendingSave();
    }
    pendingSaveRef.current = { file, body: nextBody };
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void flushPendingSave(), 500);
  }, [flushPendingSave]);

  /** Drops a pending save for `path` without writing it — for when the note is about to be
   * deleted or overwritten, where a late write would resurrect or clobber it. */
  function discardPendingSave(path: string) {
    if (pendingSaveRef.current?.file.path !== path) return;
    window.clearTimeout(saveTimer.current);
    pendingSaveRef.current = null;
  }

  /** The user's side of a conflict: the live editor state while the note is still open (it may have
   * kept changing behind the dialog, e.g. a generation landing), otherwise what was captured. */
  function conflictMine(c: NoteConflict): VaultFile {
    const live = activeFileRef.current;
    if (live?.path !== c.mine.path) return c.mine;
    return { ...live, body: currentDoc() };
  }

  /** Settles a conflict. The losing side is always saved as a snapshot first, so either choice can
   * be undone from Version history. */
  async function resolveConflict(choice: "mine" | "disk") {
    const c = conflictRef.current;
    if (!c || !vaultPath) return;
    conflictRef.current = null;
    setConflict(null);
    discardPendingSave(c.mine.path);
    const mine = conflictMine(c);
    try {
      if (choice === "mine") {
        if (c.disk) await saveSnapshot(vaultPath, c.disk);
        const nextFm: NoteFrontMatter = { ...mine.fm, ...compileFrontmatter(mine.body, settings.lonelogContextDepth) };
        const updated: VaultFile = { ...mine, fm: nextFm };
        await writeVaultFile(updated.path, updated.fm, updated.body, { force: true });
        applyFileState(updated);
        if (!c.disk) await refreshFiles(vaultPath);
        flashStatus(c.disk ? "Kept your version. The outside version is in Version history." : `Saved ${mine.name} again.`);
      } else {
        await saveSnapshot(vaultPath, mine);
        if (c.disk) {
          applyFileState(await openVaultFile(mine.path), true);
          flashStatus("Loaded the outside version. Yours is in Version history.");
        } else {
          if (activeFileRef.current?.path === mine.path) closeNote();
          await refreshFiles(vaultPath);
          flashStatus(`Closed ${mine.name}. Your version is in its Version history folder.`);
        }
      }
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  // When the window comes back (e.g. after editing the note in another program), check the open
  // note against the disk. With no unsaved edits the outside version just loads; with unsaved edits
  // the save attempt raises the conflict dialog.
  useEffect(() => {
    async function checkActiveNote() {
      const file = activeFileRef.current;
      if (!file || conflictRef.current) return;
      if (pendingSaveRef.current) {
        await flushPendingSave();
        return;
      }
      const change = await checkExternalChange(file.path).catch(() => null);
      // Bail if the user switched notes or started typing while the disk was being read.
      if (!change || change.kind === "unchanged" || activeFileRef.current?.path !== file.path || pendingSaveRef.current) return;
      if (change.kind === "deleted") {
        raiseConflict(conflictMine({ mine: file, disk: null }), null);
        return;
      }
      applyFileState(await openVaultFile(file.path), true);
      flashStatus(`Reloaded ${file.name}: it was changed outside Sybyl.`);
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void checkActiveNote();
    }
    const onFocus = () => void checkActiveNote();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flushPendingSave]);

  function handleBodyChange(next: string) {
    setBody(next);
    const file = activeFileRef.current;
    if (file) persistBody(file, next);
  }

  /** Records an edit made directly through the editor view: syncs `body` and schedules the save. */
  function syncFromView(view: EditorView) {
    const nextBody = docWithoutLiveOutput(view.state);
    setBody(nextBody);
    const file = activeFileRef.current;
    if (file) persistBody(file, nextBody);
  }

  function insertFormatted(formatted: string, placement: Placement): InsertedRange | null {
    const file = activeFileRef.current;
    const view = editorViewRef.current;
    if (view) {
      const range = insertAt(view, placement, formatted);
      syncFromView(view);
      return range;
    } else if (file) {
      const nextBody = `${body}\n${formatted}\n`;
      setBody(nextBody);
      persistBody(file, nextBody);
    }
    return null;
  }

  /** Replaces a previously-inserted range in place (used by regenerate). Returns the new range so
   * a further regenerate can chain off of it. */
  function replaceFormatted(formatted: string, range: InsertedRange): InsertedRange | null {
    const view = editorViewRef.current;
    if (!view) return null;
    view.dispatch({ changes: { from: range.from, to: range.to, insert: formatted } });
    view.focus();
    syncFromView(view);
    return { from: range.from, to: range.from + formatted.length };
  }

  /** Writes a frontmatter patch for the active file to disk and updates in-memory state. */
  async function updateActiveFrontmatter(patch: Partial<NoteFrontMatter>) {
    const file = activeFileRef.current;
    if (!file) return;
    const updated: VaultFile = { ...file, fm: { ...file.fm, ...patch }, body: currentDoc() };
    // In memory first: on a conflict the patch (e.g. a freshly digested game_context) then rides
    // along on the user's side instead of being lost.
    applyFileState(updated);
    await writeGuarded(updated);
  }

  // ---- Vault and note-level actions ----

  async function changeVault() {
    const picked = await pickVaultFolder();
    if (!picked) return;
    await flushPendingSave();
    setVaultPath(picked);
    closeNote();
    await refreshFiles(picked);
  }

  async function createNote(values: Record<string, string>) {
    if (!vaultPath) return;
    const sessionType: SessionType = values.session_type?.trim() === "one_shot" ? "one_shot" : "campaign";
    const today = todayIsoDate();
    const fm = {
      title: values.title?.trim(),
      pc_name: values.pc_name?.trim(),
      player: values.player?.trim(),
      ruleset: values.ruleset?.trim(),
      genre: values.genre?.trim(),
      tools: values.tools?.trim(),
      themes: values.themes?.trim(),
      tone: values.tone?.trim(),
      notes: values.notes?.trim(),
      session_type: sessionType,
      game_context: values.game_context?.trim() ?? "",
      oracle_mode: "yes-no" as const,
      scene_counter: 1,
      session_number: 1,
      start_date: today,
      last_update: today
    };
    const file = await createVaultFile(vaultPath, fm, "");
    const updated = await refreshFiles(vaultPath);
    void selectFile(updated.find((f) => f.path === file.path) ?? file);
  }

  /** Onboarding: adds the sample campaign to the vault (a new copy each time) and opens it. */
  async function createSampleCampaign() {
    if (!vaultPath) return;
    try {
      const file = await createVaultFile(vaultPath, sampleCampaignFrontmatter(todayIsoDate()), SAMPLE_CAMPAIGN_BODY, SAMPLE_FILE_NAME);
      const updated = await refreshFiles(vaultPath);
      void selectFile(updated.find((f) => f.path === file.path) ?? file);
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  async function importNote() {
    if (!vaultPath) return;
    const picked = await open({
      multiple: false,
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }]
    });
    if (!picked || Array.isArray(picked)) return;
    try {
      const imported = await importNoteFile(vaultPath, picked);
      const updated = await refreshFiles(vaultPath);
      const match = updated.find((f) => f.path === imported.path) ?? imported;
      void selectFile(match);
      flashStatus(`Imported: ${match.name}`);
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  async function deleteNote(target: VaultFile) {
    if (!vaultPath) return;
    discardPendingSave(target.path);
    try {
      await deleteVaultFile(target.path);
      await deleteSnapshots(vaultPath, target.name).catch(() => {});
      await deleteDeckState(vaultPath, target.name).catch(() => {});
      if (activeFileRef.current?.path === target.path) closeNote();
      await refreshFiles(vaultPath);
      flashStatus(`Deleted: ${target.name}`);
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  async function exportNote() {
    const file = activeFileRef.current;
    if (!file) return;
    const target = await save({
      defaultPath: file.name,
      filters: [{ name: "Markdown", extensions: ["md", "markdown"] }]
    });
    if (!target) return;
    try {
      await exportNoteTo(target, file.fm, currentDoc());
      flashStatus(`Exported to ${target}`);
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  // ---- Version history ----

  async function saveSnapshotNow() {
    const file = activeFileRef.current;
    if (!vaultPath || !file) return;
    await saveSnapshot(vaultPath, { ...file, body: currentDoc() });
    flashStatus("Snapshot saved.");
  }

  async function openVersionHistory() {
    const file = activeFileRef.current;
    if (!vaultPath || !file) return;
    setSnapshots(await listSnapshots(vaultPath, file.name));
    setHistoryOpen(true);
  }

  /** Restores a snapshot's content into the active note. The note's own current state is saved
   * as a fresh snapshot first, so a restore is itself reversible from the same history list. */
  async function restoreSnapshot(snapshot: Snapshot) {
    const file = activeFileRef.current;
    if (!vaultPath || !file) return;
    setHistoryOpen(false);
    discardPendingSave(file.path);
    try {
      await saveSnapshot(vaultPath, { ...file, body: currentDoc() });
      const restored = await readVaultFile(snapshot.path);
      const updated: VaultFile = { ...file, fm: { ...file.fm, ...restored.fm }, body: restored.body };
      // In memory first, so on a conflict the restored version is the user's side.
      applyFileState(updated, true);
      if (await writeGuarded(updated)) flashStatus("Restored previous version.");
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  return {
    activeFile,
    activeFileRef,
    editorViewRef,
    body,
    noteEpoch,
    conflict,
    snapshots,
    historyOpen,
    closeVersionHistory: () => setHistoryOpen(false),
    selectFile,
    handleBodyChange,
    syncFromView,
    currentDoc,
    insertFormatted,
    replaceFormatted,
    updateActiveFrontmatter,
    resolveConflict,
    changeVault,
    createNote,
    importNote,
    deleteNote,
    exportNote,
    createSampleCampaign,
    saveSnapshotNow,
    openVersionHistory,
    restoreSnapshot
  };
}
