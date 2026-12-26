import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import Editor from "./components/Editor";
import Sidebar from "./components/Sidebar";
import SettingsModal from "./components/SettingsModal";
import PromptModal, { PromptField } from "./components/PromptModal";
import CommandPalette, { CommandItem } from "./components/CommandPalette";
import FileSwitcher from "./components/FileSwitcher";
import ListPickerModal from "./components/ListPickerModal";
import SourceManagerModal from "./components/SourceManagerModal";
import FormatToolbar from "./components/FormatToolbar";
import CampaignInfoPanel from "./components/CampaignInfoPanel";
import ConfirmModal from "./components/ConfirmModal";
import ConflictModal from "./components/ConflictModal";
import ToolkitPanel from "./components/ToolkitPanel";
import DashboardPanel from "./components/DashboardPanel";
import VersionHistoryModal from "./components/VersionHistoryModal";
import UserGuideModal from "./components/UserGuideModal";
import PlayComposer, { PlayComposerHandle } from "./components/PlayComposer";
import SideDrawer, { DrawerTab } from "./components/SideDrawer";
import NoteMenu from "./components/NoteMenu";
import SelectionBubble, { SelectionBubbleHandle } from "./components/SelectionBubble";
import ThreadProposals from "./components/ThreadProposals";
import StatusToast from "./components/StatusToast";
import { HeadingPickerHandle } from "./components/HeadingPicker";
import { BookOpen, CaseSensitive, Command, Dices, Ellipsis, Info, LayoutDashboard, ListTree, Menu, Moon, ScrollText, Search, Settings, Sun } from "lucide-react";
import SceneIndexPanel, { SceneIndexHandle } from "./components/SceneIndexPanel";
import CloseSceneModal from "./components/CloseSceneModal";
import ReadingView from "./components/ReadingView";
import WelcomePanel from "./components/WelcomePanel";
import { isAndroid } from "./lib/vault";
import { StoryMode } from "./lib/lonelog/story";
import { extractDashboard, ThreadState } from "./lib/lonelog/dashboard";
import { extractOutline, sceneAtLine } from "./lib/lonelog/outline";
import { nextSummaryChunk } from "./lib/lonelog/storySummary";
import { VaultFile } from "./lib/types";
import { useStatus } from "./hooks/useStatus";
import { useSettings } from "./hooks/useSettings";
import { useModals } from "./hooks/useModals";
import { useVaultState } from "./hooks/useVaultState";
import { useActiveNote } from "./hooks/useActiveNote";
import { useGeneration } from "./hooks/useGeneration";
import { useToolkit } from "./hooks/useToolkit";
import { useFormatting } from "./hooks/useFormatting";
import { usePlayCommands } from "./hooks/usePlayCommands";
import { useSourceCommands } from "./hooks/useSourceCommands";
import { noteTitle, useStoryExport } from "./hooks/useStoryExport";
import "./App.css";

const NEW_NOTE_FIELDS: PromptField[] = [
  { key: "title", label: "Campaign title", optional: true },
  { key: "pc_name", label: "Character name", optional: true },
  { key: "player", label: "Player", optional: true },
  { key: "ruleset", label: "Ruleset", optional: true, placeholder: "Ironsworn" },
  { key: "genre", label: "Genre", optional: true },
  { key: "tools", label: "Tools", optional: true },
  { key: "themes", label: "Themes", optional: true },
  { key: "tone", label: "Tone", optional: true },
  { key: "notes", label: "Notes", optional: true },
  {
    key: "session_type",
    label: "Type",
    defaultValue: "campaign",
    options: [
      { value: "campaign", label: "Campaign" },
      { value: "one_shot", label: "One-shot" }
    ]
  },
  { key: "game_context", label: "Game context", optional: true }
];

/** Composes the app's hooks (src/hooks/) and lays out the UI. State and behavior live in the
 * hooks; what's left here is which panel or dialog is open. */
export default function App() {
  const status = useStatus();
  const { settings, saveSettings, toggleTheme, toggleFormatToolbar } = useSettings();
  const modals = useModals();
  const vault = useVaultState();
  const { vaultPath, files } = vault;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newNoteOpen, setNewNoteOpen] = useState(false);
  const [sourceManagerOpen, setSourceManagerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VaultFile | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Reading mode shows the log as a formatted journal in place of the editor, which stays mounted.
  const [reading, setReading] = useState(false);
  const [storyMode, setStoryMode] = useState<StoryMode>("story");
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("toolkit");
  const [userGuideOpen, setUserGuideOpen] = useState(false);
  // The end-of-scene review, with the scene and open threads as they were when it opened.
  const [closeScene, setCloseScene] = useState<{ sceneLabel?: string; threads: ThreadState[]; storyRange?: string } | null>(null);
  const [version, setVersion] = useState("");

  const note = useActiveNote({ vault, settings, status, onSelect: () => setSidebarOpen(false) });
  const { activeFile, activeFileRef, body } = note;
  const generation = useGeneration({ settings, note, status });
  const { loading } = generation;
  const toolkit = useToolkit({ vaultPath, note, status });
  const formatting = useFormatting(note.editorViewRef, modals);
  const play = usePlayCommands({ settings, note, generation, modals, status });
  const sources = useSourceCommands({ vaultPath, note, generation, modals, status });
  const storyExport = useStoryExport({ note, modals, status });

  const composerRef = useRef<PlayComposerHandle | null>(null);
  const bubbleRef = useRef<SelectionBubbleHandle | null>(null);
  const headingPickerRef = useRef<HeadingPickerHandle | null>(null);
  const sceneIndexRef = useRef<SceneIndexHandle | null>(null);
  const bubbleFrame = useRef<number | undefined>(undefined);

  useEffect(() => {
    getVersion().then(setVersion).catch(() => {});
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Mirrors the Commands button's disabled state: every palette command needs an open note.
        if (activeFileRef.current) setPaletteOpen((open) => !open);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setSwitcherOpen((open) => !open);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        composerRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeFileRef]);

  /** Deferred a frame: CodeMirror calls this from inside its update cycle, where reading layout
   * (coordsAtPos) isn't allowed, and a burst of scroll events only needs one reposition. */
  function scheduleBubbleUpdate() {
    if (bubbleFrame.current !== undefined) return;
    bubbleFrame.current = requestAnimationFrame(() => {
      bubbleFrame.current = undefined;
      bubbleRef.current?.update();
      headingPickerRef.current?.sync();
      sceneIndexRef.current?.sync();
    });
  }

  // Stable, so SceneIndexPanel's effect doesn't re-run on every App render.
  const getEditorView = useCallback(() => note.editorViewRef.current, [note.editorViewRef]);

  /** Opens the side drawer on `tab`, or closes it if it's already showing that tab. */
  function toggleDrawer(tab: DrawerTab) {
    if (drawerOpen && drawerTab === tab) {
      setDrawerOpen(false);
    } else {
      setDrawerTab(tab);
      setDrawerOpen(true);
    }
  }

  function openCloseScene() {
    if (!activeFileRef.current || loading) return;
    const doc = note.currentDoc();
    const view = note.editorViewRef.current;
    const cursorLine = view ? view.state.doc.lineAt(view.state.selection.main.head).number : doc.split("\n").length;
    const sceneLabel = sceneAtLine(extractOutline(doc), cursorLine)?.label;
    const chunk = nextSummaryChunk(doc, activeFileRef.current.fm.story_so_far_through, sceneLabel);
    setCloseScene({
      sceneLabel,
      storyRange: chunk && (chunk.fromLabel === chunk.throughLabel ? chunk.fromLabel : `${chunk.fromLabel}-${chunk.throughLabel}`),
      threads: extractDashboard(doc).threads.filter((t) => t.state.toLowerCase() !== "closed")
    });
  }

  function confirmDeleteNote() {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (target) void note.deleteNote(target);
  }

  const commands: CommandItem[] = [
    { id: "ask-oracle", label: "Ask Oracle", run: play.cmdAskOracle },
    { id: "start-scene", label: "Start Scene", run: play.cmdStartScene },
    { id: "declare-action", label: "Declare Action", run: play.cmdDeclareAction },
    { id: "interpret-oracle", label: "Interpret Oracle Roll", run: () => void play.cmdInterpretOracle() },
    { id: "expand-scene", label: "Expand Scene", run: () => void play.cmdExpandScene() },
    { id: "adventure-seed", label: "Adventure Seed", run: play.cmdAdventureSeed },
    { id: "what-now", label: "What Now", run: () => void play.cmdWhatNow() },
    { id: "what-can-i-do", label: "What Can I Do", run: () => void play.cmdWhatCanIDo() },
    { id: "close-scene", label: "Close Scene", run: openCloseScene },
    { id: "update-story-so-far", label: "Update Story So Far", run: () => void play.cmdUpdateStorySoFar() },
    { id: "toggle-reading", label: reading ? "Back to Editing" : "Reading Mode", run: () => setReading((v) => !v) },
    { id: "export-story", label: "Export Story (Markdown or PDF)", run: storyExport.exportStory },
    { id: "insert-campaign-header", label: "Insert Campaign Header", run: play.cmdInsertCampaignHeader },
    { id: "new-session-header", label: "New Session Header", run: play.cmdNewSessionHeader },
    { id: "edit-campaign-info", label: "Edit Campaign Info", run: play.cmdEditCampaignInfo },
    { id: "insert-quick-scene", label: "Insert Scene Template", run: play.cmdInsertQuickScene },
    { id: "add-source-file", label: "Add Source File", run: () => void sources.cmdAddSourceFile() },
    { id: "manage-sources", label: "Manage Sources", run: () => setSourceManagerOpen(true) },
    { id: "ask-the-rules", label: "Ask the Rules", run: sources.cmdAskTheRules },
    { id: "generate-character", label: "Generate Character", run: sources.cmdGenerateCharacter },
    { id: "digest-source", label: "Digest Source into Game Context", run: sources.cmdDigestSource }
  ];

  function runCommand(cmd: CommandItem) {
    setPaletteOpen(false);
    if (!activeFile || loading) return;
    cmd.run();
  }

  return (
    <div className="app-shell">
      <Sidebar
        files={files}
        activePath={activeFile?.path ?? null}
        onSelect={note.selectFile}
        onChangeVault={note.changeVault}
        onNewNote={() => setNewNoteOpen(true)}
        onImportNote={note.importNote}
        onDeleteNote={setDeleteTarget}
        vaultPath={vaultPath}
        version={version}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <main className="main-pane">
        <div className="command-bar">
          <button className="sidebar-toggle icon-button" onClick={() => setSidebarOpen((v) => !v)} title="Toggle vault sidebar">
            <Menu size={18} />
          </button>
          {activeFile ? (
            <div className="note-header">
              <NoteMenu
                title={noteTitle(activeFile)}
                onEditInfo={play.cmdEditCampaignInfo}
                onSaveSnapshot={note.saveSnapshotNow}
                onVersionHistory={note.openVersionHistory}
                onExport={note.exportNote}
                onExportStory={storyExport.exportStory}
                onDelete={() => setDeleteTarget(activeFile)}
              />
              <button
                className={`icon-button${settings.showFormatToolbar ? " active" : ""}`}
                onClick={toggleFormatToolbar}
                title={settings.showFormatToolbar ? "Hide the formatting toolbar" : "Show the formatting toolbar"}
                aria-pressed={settings.showFormatToolbar}
              >
                <CaseSensitive size={18} />
              </button>
              <button
                className={`icon-button${reading ? " active" : ""}`}
                onClick={() => setReading((v) => !v)}
                title={reading ? "Back to editing" : "Reading mode: the log as a formatted journal"}
                aria-pressed={reading}
              >
                <ScrollText size={18} />
              </button>
            </div>
          ) : (
            <span className="active-file-name">No note open</span>
          )}
          <button
            className="command-menu-toggle icon-button"
            onClick={() => setCommandMenuOpen((v) => !v)}
            title="More actions"
          >
            <Ellipsis size={18} />
          </button>
          <div className={`command-bar-actions${commandMenuOpen ? " command-bar-actions-open" : ""}`}>
            <button
              disabled={!vaultPath}
              onClick={() => { setSwitcherOpen(true); setCommandMenuOpen(false); }}
              title="Search notes by name or content (Ctrl+O)"
            >
              <Search size={15} /> Search
            </button>
            <button
              disabled={!activeFile || loading}
              onClick={() => { setPaletteOpen(true); setCommandMenuOpen(false); }}
              title="All commands (Ctrl+K)"
            >
              <Command size={15} /> Commands
            </button>
            <span className="command-bar-divider" />
            <button
              disabled={!vaultPath}
              className={drawerOpen && drawerTab === "toolkit" ? "active" : undefined}
              onClick={() => { toggleDrawer("toolkit"); setCommandMenuOpen(false); }}
              title="Dice, oracle, cards, tables and other offline tools"
            >
              <Dices size={15} /> Toolkit
            </button>
            <button
              disabled={!activeFile}
              className={drawerOpen && drawerTab === "scenes" ? "active" : undefined}
              onClick={() => { toggleDrawer("scenes"); setCommandMenuOpen(false); }}
              title="Sessions and scenes in this note"
            >
              <ListTree size={15} /> Scenes
            </button>
            <button
              disabled={!activeFile}
              className={drawerOpen && drawerTab === "dashboard" ? "active" : undefined}
              onClick={() => { toggleDrawer("dashboard"); setCommandMenuOpen(false); }}
              title="Open threads, clocks, and tracks for this campaign"
            >
              <LayoutDashboard size={15} /> Dashboard
            </button>
            <button
              disabled={!activeFile}
              className={drawerOpen && drawerTab === "info" ? "active" : undefined}
              onClick={() => { toggleDrawer("info"); setCommandMenuOpen(false); }}
              title="Campaign info for this note"
            >
              <Info size={15} /> Info
            </button>
            <span className="command-bar-divider" />
            <button
              className="icon-button"
              onClick={() => { toggleTheme(); setCommandMenuOpen(false); }}
              title={settings.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label="Toggle theme"
            >
              {settings.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              <span className="menu-only-label">{settings.theme === "dark" ? "Light theme" : "Dark theme"}</span>
            </button>
            <button
              className="icon-button"
              onClick={() => { setSettingsOpen(true); setCommandMenuOpen(false); }}
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={17} />
              <span className="menu-only-label">Settings</span>
            </button>
            <button
              className="icon-button"
              onClick={() => { setUserGuideOpen(true); setCommandMenuOpen(false); }}
              title="User Guide"
              aria-label="User Guide"
            >
              <BookOpen size={17} />
              <span className="menu-only-label">User Guide</span>
            </button>
          </div>
        </div>
        <div className="workspace">
          <div className={`editor-column${reading && activeFile ? " editor-column-reading" : ""}`}>
            <StatusToast
              message={status.status}
              loading={loading}
              canRegenerate={generation.canRegenerate}
              onCancel={generation.cancelGeneration}
              onRegenerate={generation.regenerateLast}
              onDismiss={status.dismissStatus}
            />
            {activeFile ? (
              <>
                {settings.showFormatToolbar && !reading && <FormatToolbar {...formatting} headingPickerRef={headingPickerRef} />}
                <Editor
                  value={body}
                  onChange={note.handleBodyChange}
                  theme={settings.theme}
                  editorRef={note.editorViewRef}
                  onSelectionChange={scheduleBubbleUpdate}
                />
                {reading && (
                  <ReadingView
                    body={body}
                    fm={activeFile.fm}
                    fallbackTitle={noteTitle(activeFile)}
                    mode={storyMode}
                    onModeChange={setStoryMode}
                  />
                )}
                <SelectionBubble
                  ref={bubbleRef}
                  getView={() => note.editorViewRef.current}
                  onBold={formatting.onBold}
                  onItalic={formatting.onItalic}
                  onStrikethrough={formatting.onStrikethrough}
                  onCode={formatting.onCode}
                  onLink={formatting.onLink}
                />
                <ThreadProposals
                  proposals={generation.threadProposals}
                  disabled={loading}
                  onAccept={play.acceptThreadProposal}
                  onDismiss={generation.dismissThreadProposal}
                />
                <PlayComposer
                  ref={composerRef}
                  disabled={!activeFile}
                  loading={loading}
                  hasSelection={play.hasSelection}
                  onSubmit={play.handleComposerSubmit}
                  onExpandScene={() => void play.cmdExpandScene("end-of-note")}
                  onWhatNow={() => void play.cmdWhatNow("end-of-note")}
                  onWhatCanIDo={() => void play.cmdWhatCanIDo("end-of-note")}
                  onCloseScene={openCloseScene}
                  onMoreCommands={() => setPaletteOpen(true)}
                />
              </>
            ) : (
              <WelcomePanel
                noVault={!vaultPath}
                emptyVault={files.length === 0}
                canChooseVault={!isAndroid()}
                onChooseVault={() => void note.changeVault()}
                onSample={() => void note.createSampleCampaign()}
                onNewNote={() => setNewNoteOpen(true)}
                onOpenGuide={() => setUserGuideOpen(true)}
              />
            )}
          </div>
          <SideDrawer
            open={drawerOpen}
            tab={drawerTab}
            onTabChange={setDrawerTab}
            onClose={() => setDrawerOpen(false)}
            panes={[
              { id: "toolkit", label: "Toolkit", content: vaultPath ? <ToolkitPanel {...toolkit} /> : null },
              {
                id: "scenes",
                label: "Scenes",
                content: activeFile ? (
                  <SceneIndexPanel
                    ref={sceneIndexRef}
                    body={body}
                    getView={getEditorView}
                    onJumped={() => {
                      if (window.matchMedia("(max-width: 720px)").matches) setDrawerOpen(false);
                    }}
                  />
                ) : null
              },
              { id: "dashboard", label: "Dashboard", content: activeFile ? (
                  <DashboardPanel
                    body={body}
                    disabled={loading}
                    onLog={(line) => void play.appendLine(line)}
                    onNewElement={play.cmdNewElement}
                  />
                ) : null },
              {
                id: "info",
                label: "Info",
                content: activeFile ? <CampaignInfoPanel fm={activeFile.fm} onEdit={play.cmdEditCampaignInfo} /> : null
              }
            ]}
          />
        </div>
      </main>

      {settingsOpen && (
        <SettingsModal settings={settings} onSave={saveSettings} onClose={() => setSettingsOpen(false)} />
      )}
      {newNoteOpen && (
        <PromptModal
          title="New Note"
          fields={NEW_NOTE_FIELDS}
          onSubmit={(values) => {
            setNewNoteOpen(false);
            void note.createNote(values);
          }}
          onCancel={() => setNewNoteOpen(false)}
        />
      )}
      {modals.activeModal && (
        <PromptModal
          title={modals.activeModal.title}
          fields={modals.activeModal.fields}
          onSubmit={modals.activeModal.onSubmit}
          onCancel={modals.closeModal}
        />
      )}
      {paletteOpen && (
        <CommandPalette commands={commands} onRun={runCommand} onClose={() => setPaletteOpen(false)} />
      )}
      {switcherOpen && (
        <FileSwitcher
          files={files}
          onPick={(file) => {
            setSwitcherOpen(false);
            void note.selectFile(file);
          }}
          onClose={() => setSwitcherOpen(false)}
        />
      )}
      {modals.activeListPicker && (
        <ListPickerModal
          title={modals.activeListPicker.title}
          items={modals.activeListPicker.items}
          onPick={modals.activeListPicker.onPick}
          onClose={modals.closeListPicker}
        />
      )}
      {sourceManagerOpen && (
        <SourceManagerModal
          sources={activeFile?.fm.sources ?? []}
          onRemove={sources.removeSource}
          onClose={() => setSourceManagerOpen(false)}
        />
      )}
      {note.historyOpen && activeFile && (
        <VersionHistoryModal
          noteName={activeFile.name}
          snapshots={note.snapshots}
          onRestore={note.restoreSnapshot}
          onClose={note.closeVersionHistory}
        />
      )}
      {closeScene && activeFile && (
        <CloseSceneModal
          sceneLabel={closeScene.sceneLabel}
          openThreads={closeScene.threads}
          storyRange={closeScene.storyRange}
          onConfirm={(result) => {
            setCloseScene(null);
            play.applySceneClose(result, closeScene.sceneLabel);
          }}
          onCancel={() => setCloseScene(null)}
        />
      )}
      {userGuideOpen && <UserGuideModal onClose={() => setUserGuideOpen(false)} />}
      {note.conflict && (
        <ConflictModal
          noteName={note.conflict.mine.fm.pc_name || note.conflict.mine.name}
          deleted={note.conflict.disk === null}
          onKeepMine={() => void note.resolveConflict("mine")}
          onTakeDisk={() => void note.resolveConflict("disk")}
        />
      )}
      {deleteTarget && (
        <ConfirmModal
          title="Delete Note"
          message={`Permanently delete "${deleteTarget.fm.pc_name || deleteTarget.name}"? This cannot be undone.`}
          confirmLabel="Delete"
          onConfirm={confirmDeleteNote}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
