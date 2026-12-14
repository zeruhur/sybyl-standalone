import { useCallback, useEffect, useMemo, useState } from "react";
import type { ToolkitPanelProps } from "../components/ToolkitPanel";
import { formatRollResult, rollExpression } from "../lib/toolkit/diceEngine";
import { createDeckSession, DeckSession, DeckType, drawCard, formatDrawLines, formatReshuffleTag, reshuffleDeck } from "../lib/toolkit/cardEngine";
import { generateWord, WORD_CATEGORIES } from "../lib/toolkit/wordGenerators";
import { addLogEntry, ToolkitLogEntry } from "../lib/toolkit/history";
import { loadCustomDeckState, loadDeckState, saveCustomDeckState, saveDeckState } from "../lib/toolkit/deckState";
import { listTableFiles, parseTableEntries, readTableFile, rollTable, TableFile } from "../lib/toolkit/tables";
import { parseInlineTables, rollInlineTable, tableDisplayName } from "../lib/lonelog/inlineTables";
import { askOracle, formatOracleResult, normalizeChaosFactor, ORACLE_LIKELIHOODS } from "../lib/toolkit/oracleEngine";
import {
  createCustomDeckSession,
  CustomDeckSession,
  DeckFolder,
  drawCustomCard,
  imageToDataUri,
  listDeckFolders,
  reshuffleCustomDeck
} from "../lib/toolkit/customDeckEngine";
import { cutUpText, CutUpMode } from "../lib/toolkit/cutup";
import { ActiveNote } from "./useActiveNote";
import { errorMessage, StatusApi } from "./useStatus";

/** The Toolkit drawer: offline dice, oracle, cards, words, cut-up and tables. Works with no note
 * open; card decks and the Chaos Factor are saved with the open note when there is one. Returns
 * ToolkitPanel's props. */
export function useToolkit(options: { vaultPath: string | null; note: ActiveNote; status: StatusApi }): ToolkitPanelProps {
  const { vaultPath, note, status } = options;
  const { activeFile, activeFileRef } = note;
  const { flashStatus } = status;

  const [deckSession, setDeckSession] = useState<DeckSession | null>(null);
  const [customDeckSession, setCustomDeckSession] = useState<CustomDeckSession | null>(null);
  const [tableFiles, setTableFiles] = useState<TableFile[]>([]);
  const [deckFolders, setDeckFolders] = useState<DeckFolder[]>([]);
  const [oracleChaosFactor, setOracleChaosFactor] = useState(5);
  const [toolkitLog, setToolkitLog] = useState<ToolkitLogEntry[]>([]);
  // Tables defined in the open note's own text (Lonelog v1.7 §4.3.1-4.3.2).
  const noteTables = useMemo(() => parseInlineTables(note.body), [note.body]);

  const refreshTableFiles = useCallback(async (path: string) => setTableFiles(await listTableFiles(path)), []);
  const refreshDeckFolders = useCallback(async (path: string) => setDeckFolders(await listDeckFolders(path)), []);

  useEffect(() => {
    if (!vaultPath) return;
    void refreshTableFiles(vaultPath);
    void refreshDeckFolders(vaultPath);
  }, [vaultPath, refreshTableFiles, refreshDeckFolders]);

  // Each note has its own card deck and custom image deck; null (no saved deck) starts a fresh one
  // on the next draw. Cleared right away, so a draw before the saved deck loads can't save the
  // previous note's deck here, and on a vault change, since the custom deck holds image paths
  // inside the old vault.
  const activePath = activeFile?.path;
  const activeName = activeFile?.name;
  useEffect(() => {
    setDeckSession(null);
    setCustomDeckSession(null);
    if (!vaultPath || !activePath || !activeName) return;
    let current = true;
    void loadDeckState(vaultPath, activeName).then((deck) => {
      if (current) setDeckSession(deck);
    });
    void listDeckFolders(vaultPath)
      .then((folders) => loadCustomDeckState(vaultPath, activeName, folders))
      .then((deck) => {
        if (current) setCustomDeckSession(deck);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [vaultPath, activePath, activeName]);

  /** Records a Toolkit result in the session log (the History tab), then hands it back. */
  function logToolkit<T extends string | undefined>(tool: string, text: T, detail?: string, insertable = true): T {
    if (text) setToolkitLog((log) => addLogEntry(log, { tool, text, detail, insertable }));
    return text;
  }

  function reportError(prefix: string) {
    return (error: unknown) => flashStatus(`Sybyl error: ${prefix}${errorMessage(error)}`);
  }

  /** Sets the card deck, saving it with the open note so the shuffle survives a restart. With no
   * note open, the deck lasts for the session only. */
  function updateDeck(next: DeckSession) {
    setDeckSession(next);
    const file = activeFileRef.current;
    if (file && vaultPath) saveDeckState(vaultPath, file.name, next).catch(reportError("couldn't save the card deck: "));
  }

  /** Sets the custom image deck, saving it with the open note like the card deck. */
  function updateCustomDeck(next: CustomDeckSession | null) {
    setCustomDeckSession(next);
    const file = activeFileRef.current;
    if (file && vaultPath) {
      saveCustomDeckState(vaultPath, file.name, next).catch(reportError("couldn't save the custom deck: "));
    }
  }

  /** The oracle's Chaos Factor: the open note's own (saved as `chaos_factor`), or a session-only
   * value while no note is open. */
  const chaosFactor = activeFile ? normalizeChaosFactor(activeFile.fm.chaos_factor) : oracleChaosFactor;

  return {
    deckSession,
    tableFiles,
    canInsert: !!activeFile,
    noteTables: activeFile ? noteTables.map((t) => t.name) : [],
    chaosFactor,
    deckFolders,
    customDeckSession,
    log: toolkitLog,
    onClearLog: () => setToolkitLog([]),
    onRefreshTables: () => {
      if (vaultPath) void refreshTableFiles(vaultPath);
    },
    onRefreshDeckFolders: () => {
      if (vaultPath) void refreshDeckFolders(vaultPath);
    },

    onInsert(text: string) {
      if (activeFileRef.current) note.insertFormatted(text, "cursor");
    },

    onRollDice(expr: string) {
      const result = rollExpression(expr);
      if (!result) {
        flashStatus(`Sybyl: couldn't parse dice expression "${expr}".`);
        return undefined;
      }
      // A bare roll is a d: line whose total is the result (Lonelog v1.7 §3.2.1); the player adds
      // `-> outcome` when it decides something.
      return logToolkit("Dice", `d: ${formatRollResult(result)}`);
    },

    onDrawCard() {
      const session = deckSession ?? createDeckSession("standard");
      const { session: nextSession, card } = drawCard(session);
      updateDeck(nextSession);
      if (!card) return undefined;
      // Cards add-on v1.1: `tbl: draw=Qs`, then the deck's state as a [Deck:] tag.
      const reshuffled = session.drawPile.length === 0;
      return logToolkit("Cards", formatDrawLines(card, nextSession, reshuffled), session.type === "tarot" ? "Tarot" : undefined);
    },

    /** Returns the reset deck tag, so a reshuffle can be recorded in the log too. */
    onReshuffleDeck() {
      const next = reshuffleDeck(deckSession ?? createDeckSession("standard"));
      updateDeck(next);
      return formatReshuffleTag(next);
    },

    onSetDeckType(type: DeckType) {
      updateDeck(createDeckSession(type));
    },

    onGenerateWord(categoryId: string) {
      const category = WORD_CATEGORIES.find((c) => c.id === categoryId)?.label;
      const word = generateWord(categoryId);
      // Generated content is a tbl: result (v1.7 §4.3): `tbl: Noun -> lantern`.
      return logToolkit("Words", word && `tbl: ${category ?? "Word"} -> ${word}`, category);
    },

    onRollNoteTable(name: string) {
      const table = noteTables.find((t) => t.name === name);
      if (!table) return undefined;
      const rolled = rollInlineTable(table);
      if (!rolled.line) {
        flashStatus(`Sybyl: ${table.name} rolled ${rolled.value}, which no entry covers.`);
        return undefined;
      }
      return logToolkit("Tables", rolled.line, table.name);
    },

    async onRollTable(path: string) {
      try {
        const content = await readTableFile(path);
        const table = tableFiles.find((t) => t.path === path)?.name;
        const result = rollTable(parseTableEntries(content));
        // A weighted roll has no die to show, so the roll is left out: `tbl: Loot -> A broken sword`.
        return logToolkit("Tables", result && `tbl: ${tableDisplayName(table ?? "Table")} -> ${result}`, table);
      } catch (error) {
        reportError("")(error);
        return undefined;
      }
    },

    onSetChaosFactor(value: number) {
      // The number input reports transient values while typing (empty, 0, 12...); keep only valid ones.
      if (!Number.isInteger(value) || value < 1 || value > 9) return;
      if (!activeFileRef.current) {
        setOracleChaosFactor(value);
        return;
      }
      if (value === chaosFactor) return;
      note.updateActiveFrontmatter({ chaos_factor: value }).catch(reportError(""));
    },

    onAskOracle(likelihoodId: string) {
      const result = askOracle(likelihoodId, chaosFactor);
      if (!result) {
        flashStatus(`Sybyl: unknown oracle likelihood "${likelihoodId}".`);
        return undefined;
      }
      const likelihood = ORACLE_LIKELIHOODS.find((l) => l.id === likelihoodId)?.label;
      return logToolkit("Oracle", formatOracleResult(result), likelihood);
    },

    onSetCustomDeck(folder: DeckFolder) {
      void (async () => {
        const session = await createCustomDeckSession(folder);
        if (!session) flashStatus(`Sybyl: no images found in deck "${folder.name}".`);
        updateCustomDeck(session ?? null);
      })();
    },

    async onDrawCustomCard() {
      if (!customDeckSession) return undefined;
      const { session, card } = drawCustomCard(customDeckSession);
      updateCustomDeck(session);
      if (!card) return undefined;
      // Logged by file name: an image has no text form to insert into a note.
      logToolkit("Custom Deck", card.split(/[\\/]/).pop() ?? card, undefined, false);
      try {
        return { path: card, dataUri: await imageToDataUri(card) };
      } catch (error) {
        reportError("")(error);
        return undefined;
      }
    },

    onReshuffleCustomDeck() {
      if (customDeckSession) updateCustomDeck(reshuffleCustomDeck(customDeckSession));
    },

    onCutUp(text: string, mode: CutUpMode) {
      return logToolkit("Cut-up", cutUpText(text, mode));
    },

    async onLoadTableText(path: string) {
      try {
        return await readTableFile(path);
      } catch (error) {
        reportError("")(error);
        return undefined;
      }
    }
  };
}
