import { open } from "@tauri-apps/plugin-dialog";
import { inferMimeType, resolveSourcesForRequest } from "../lib/sourceUtils";
import { GenerationRequest, SourceRef } from "../lib/types";
import { importSourceFile } from "../lib/vault";
import { ActiveNote } from "./useActiveNote";
import { Generation } from "./useGeneration";
import { ModalsApi } from "./useModals";
import { errorMessage, StatusApi } from "./useStatus";

type ResolvedSources = GenerationRequest["resolvedSources"];

const NO_CONTEXT_MESSAGE =
  "No digested game context or sources attached. Use Digest Source into Game Context or Add Source File first.";

/** Commands grounded in the note's source files (rulebooks etc.): attaching and removing sources,
 * digesting one into `game_context`, and the rules/character commands that read them. */
export function useSourceCommands(options: {
  vaultPath: string | null;
  note: ActiveNote;
  generation: Generation;
  modals: ModalsApi;
  status: StatusApi;
}) {
  const { vaultPath, note, generation, modals, status } = options;
  const { activeFileRef } = note;
  const { flashStatus } = status;

  async function cmdAddSourceFile() {
    if (!vaultPath || !activeFileRef.current) return;
    const picked = await open({
      multiple: false,
      filters: [{ name: "Source", extensions: ["pdf", "txt", "md", "markdown"] }]
    });
    if (!picked || Array.isArray(picked)) return;
    try {
      const destPath = await importSourceFile(vaultPath, picked);
      const fileName = destPath.split(/[\\/]/).pop() ?? destPath;
      const ref: SourceRef = {
        label: fileName.replace(/\.[^.]+$/, ""),
        mime_type: inferMimeType(fileName),
        vault_path: destPath
      };
      const current = activeFileRef.current.fm.sources ?? [];
      const next = [...current.filter((s) => s.vault_path !== ref.vault_path), ref];
      await note.updateActiveFrontmatter({ sources: next });
      flashStatus(`Source added: ${ref.label}`);
    } catch (error) {
      flashStatus(`Sybyl error: ${errorMessage(error)}`);
    }
  }

  async function removeSource(ref: SourceRef) {
    const file = activeFileRef.current;
    if (!file) return;
    const next = (file.fm.sources ?? []).filter((s) => s.vault_path !== ref.vault_path);
    await note.updateActiveFrontmatter({ sources: next });
  }

  function pickSourceThen(noSourcesMessage: string, onPicked: (ref: SourceRef) => void) {
    const sources = activeFileRef.current?.fm.sources ?? [];
    if (!sources.length) {
      flashStatus(noSourcesMessage);
      return;
    }
    if (sources.length === 1) {
      onPicked(sources[0]);
      return;
    }
    modals.openListPicker(
      "Choose a source",
      sources.map((s) => ({ id: s.vault_path, label: s.label, description: s.mime_type })),
      (id) => {
        modals.closeListPicker();
        const ref = sources.find((s) => s.vault_path === id);
        if (ref) onPicked(ref);
      }
    );
  }

  /** Reads a source for the active provider, or reports why it can't. */
  async function resolveSource(ref: SourceRef): Promise<ResolvedSources | undefined> {
    try {
      return await resolveSourcesForRequest([ref], generation.providerIdFor(activeFileRef.current?.fm ?? {}));
    } catch (error) {
      flashStatus(`Cannot read source: ${errorMessage(error)}`);
      return undefined;
    }
  }

  /** Both commands below prefer the already-digested `game_context` (fast, no per-request file
   * re-read — see cmdDigestSource) and only fall back to requiring a raw attached source when no
   * digest exists yet. `buildSystemPrompt` (used by runRawGeneration) already injects
   * `game_context` into every request, so the game-context branch just skips the source picker. */
  function withGameContextOrSource(run: (resolvedSources: ResolvedSources, hasGameContext: boolean) => void) {
    if (activeFileRef.current?.fm.game_context?.trim()) {
      run([], true);
      return;
    }
    pickSourceThen(NO_CONTEXT_MESSAGE, (ref) => {
      void resolveSource(ref).then((resolved) => {
        if (resolved) run(resolved, false);
      });
    });
  }

  function cmdAskTheRules() {
    withGameContextOrSource((resolvedSources, hasGameContext) => {
      modals.openModal("Ask the Rules", [{ key: "question", label: "Question", placeholder: "How does Momentum work?" }], async (values) => {
        const question = values.question?.trim();
        if (!question) return;
        modals.closeModal();
        const ruleset = activeFileRef.current?.fm.ruleset ?? "the game";
        const groundingInstruction = hasGameContext
          ? "using the game context and any provided source material"
          : "using only the provided source material";
        const prompt = `You are a rules reference for "${ruleset}".
Answer the following question ${groundingInstruction}.
Be precise and cite the relevant rule or page section if possible.

Question: ${question}`;
        await generation.runRawGeneration({
          userMessage: prompt,
          maxOutputTokens: 1000,
          resolvedSources,
          onResult: (text) => {
            note.insertFormatted(`> [Rules] ${text.trim().replace(/\n/g, "\n> ")}`, "cursor");
          }
        });
      });
    });
  }

  function cmdGenerateCharacter() {
    withGameContextOrSource((resolvedSources, hasGameContext) => {
      modals.openModal(
        "Generate Character",
        [{ key: "concept", label: "Character concept", optional: true, placeholder: "Leave blank for a random character." }],
        async (values) => {
          modals.closeModal();
          const concept = values.concept?.trim();
          const ruleset = activeFileRef.current?.fm.ruleset ?? "the game";
          const formatInstruction = `Format the output as a Lonelog PC tag. Use the multi-line form for complex characters:
[PC:Name
  | stat: HP X, Stress Y
  | gear: item1, item2
  | trait: value1, value2
]
Include all stats and fields exactly as defined by the rules. Output the tag only — no extra commentary.`;
          const groundingInstruction = hasGameContext
            ? "Using the game context and any provided source material,"
            : "Using ONLY the character creation rules in the provided source material,";
          const prompt = `${groundingInstruction} generate a character for "${ruleset}".

Follow the exact character creation procedure described in the rules. Do not invent mechanics not present in the source.

${concept ? `Character concept: ${concept}` : "Generate a random character."}

${formatInstruction}`;
          await generation.runRawGeneration({
            userMessage: prompt,
            maxOutputTokens: 1500,
            resolvedSources,
            onResult: (text) => {
              note.insertFormatted(text.trim(), "cursor");
            }
          });
        }
      );
    });
  }

  function cmdDigestSource() {
    pickSourceThen("No sources attached to this note. Use Add Source File first.", async (ref) => {
      const resolvedSources = await resolveSource(ref);
      if (!resolvedSources) return;
      const ruleset = activeFileRef.current?.fm.ruleset ?? "the game";
      const digestPrompt = `Distill the following source material for use in a solo tabletop RPG session of "${ruleset}".

Extract and condense into a compact reference:
- Core rules and mechanics relevant to play
- Key factions, locations, characters, and world facts
- Tone, genre, and setting conventions
- Any tables, move lists, or random generators

Be concise and specific. Preserve game-mechanical details. Omit flavor prose and examples.`;
      await generation.runRawGeneration({
        userMessage: digestPrompt,
        maxOutputTokens: 2000,
        resolvedSources,
        onResult: async (text) => note.updateActiveFrontmatter({ game_context: text })
      });
    });
  }

  return { cmdAddSourceFile, removeSource, cmdAskTheRules, cmdGenerateCharacter, cmdDigestSource };
}
