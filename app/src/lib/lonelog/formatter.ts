import { DIALOGUE_LINE, OPTION_LABEL } from "./beats";

export interface LonelogFormatOptions {
  wrapInCodeBlock: boolean;
  sceneId?: string;
  /** The PC's name, to recognize lines a model wrote in the PC's mouth. */
  pcName?: string;
}

function fence(content: string): string {
  return `\`\`\`\n${content}\n\`\`\``;
}

function cleanAiText(text: string): string {
  return text.replace(/^>\s*/gm, "").trim();
}

/** `[N:Marta|afraid]: "Go."`, the way some models write a speaker. */
const TAG_SPEAKER = /^\[#?(N|PC):([^\]|]*)[^\]]*\]\s*:\s*(["“«].*)$/;
/** `Marta: "Go."`, `Marta: (whispers) "Go."`, `N:Marta: "Go."`: one or two capitalized words, so that `The letter says: "…"` stays a consequence. */
const NAME_SPEAKER = /^(?:N:\s*)?(\p{Lu}[\p{L}\p{N}'’-]*(?: \p{Lu}[\p{L}\p{N}'’-]*)?):\s*((?:[([][^)\]]*[)\]]\s*)?["“«].*)$/u;

/** A line of the answer that is speech, in Lonelog's dialogue form (§4.4). Null for any other line,
 * "" for one that speaks for the PC, whose words are the player's alone. */
function dialogueLine(line: string, pcName?: string): string | null {
  const plain = line.replace(/^\*\*([^*]+)\*\*/, "$1");
  const tag = TAG_SPEAKER.exec(plain);
  const named = NAME_SPEAKER.exec(plain);
  const [type, name, speech] =
    tag?.slice(1) ?? (named && named[1] !== "PC" && named[1] !== "N" ? ["N", named[1], named[2]] : DIALOGUE_LINE.exec(plain)?.slice(1) ?? []);
  if (!type) return null;
  const speaker = name?.trim().toLowerCase() ?? "";
  const pc = pcName?.trim().toLowerCase();
  if (type === "PC" || (pc && speaker && (speaker === pc || speaker === pc.split(/\s+/)[0]))) return "";
  return `N${name?.trim() ? ` (${name.trim()})` : ""}: ${speech}`;
}

/** The model's answer as `=>` lines and lines of dialogue. Models often start a line with `->`, or
 * repeat the symbol. */
function consequenceLines(aiText: string, opts: LonelogFormatOptions): string {
  return cleanAiText(aiText)
    .split("\n")
    .map((line) => line.trim().replace(/^(?:(?:=>|->)\s*)+|(?:\s*(?:=>|->))+$/g, ""))
    .filter(Boolean)
    .map((line) => dialogueLine(line, opts.pcName) ?? `=> ${line}`)
    .filter(Boolean)
    .join("\n");
}

export function formatStartScene(
  aiText: string,
  sceneId: string,
  sceneDesc: string,
  _opts: LonelogFormatOptions
): string {
  // The trailing *...* is required by the scene parser/highlighter's regex even when there's no
  // description to show — dropping it entirely would make the header unrecognizable as a scene.
  const header = `### ${sceneId} *${sceneDesc.trim()}*`;
  const body = cleanAiText(aiText);
  return `${header}\n\n${body}`;
}

export function formatDeclareAction(
  action: string,
  roll: string,
  aiConsequence: string,
  opts: LonelogFormatOptions
): string {
  const consequence = consequenceLines(aiConsequence, opts);
  const rollLine = roll.trim() ? `\nd: ${roll}` : "";
  const notation = `@ ${action}${rollLine}\n${consequence}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

/** What the PC says, as the player wrote it, and the answer to it. */
export function formatSpeak(pcLine: string, roll: string, aiAnswer: string, opts: LonelogFormatOptions): string {
  const rollLine = roll.trim() ? `\nd: ${roll}` : "";
  const notation = `${pcLine}${rollLine}\n${consequenceLines(aiAnswer, opts)}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

export function formatAskOracle(
  question: string,
  oracleResult: string,
  aiInterpretation: string,
  opts: LonelogFormatOptions
): string {
  const interpretation = consequenceLines(aiInterpretation, opts);
  const notation = `? ${question}\n-> ${oracleResult}\n${interpretation}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

export function formatInterpretOracle(
  aiInterpretation: string,
  opts: LonelogFormatOptions
): string {
  const interpretation = consequenceLines(aiInterpretation, opts);
  return opts.wrapInCodeBlock ? fence(interpretation) : interpretation;
}

/** Options the player hasn't chosen, one `(option: …)` meta note per line (Lonelog v1.7 §4.5 lets
 * labels be free). As `=>` lines, later requests would read them as things that happened. Anything
 * that would end the note early or change an element's state is flattened to plain text. */
export function formatOptions(aiOptions: string, opts: LonelogFormatOptions): string {
  const options = cleanAiText(aiOptions)
    .split("\n")
    .map((line) =>
      line
        .trim()
        .replace(/^(?:(?:=>|->)\s*|[-*•]\s+)+/, "")
        .replace(/\[#?[A-Z][A-Za-z]*:([^\]|]*)[^\]]*\]/g, (_tag, name: string) => name.trim())
        .replace(/^\(option:\s*(.*)\)$/i, "$1")
        .replace(/^(\d+)\)/, "$1.")
        .replace(/\(/g, "[")
        .replace(/\)/g, "]")
        .trim()
    )
    .filter(Boolean)
    .map((line) => `(${OPTION_LABEL}: ${line})`)
    .join("\n");
  return opts.wrapInCodeBlock ? fence(options) : options;
}

export function formatExpandScene(aiProse: string, _opts: LonelogFormatOptions): string {
  return `\\---\n${cleanAiText(aiProse)}\n---\\`;
}

/** Lonelog v1.7 §4.3.3: a result axis is `Axis: roll -> result`, the roll optional. Without the
 * `->`, an indented line under `tbl:` reads as a table *definition* entry (D.3.5), so a rollless
 * `Premise: text` becomes `Premise: -> text`. */
function toResultAxis(line: string): string {
  if (line.includes("->")) return line;
  const match = line.match(/^([^:]{1,40}):\s*(.+)$/);
  return match ? `${match[1]}: -> ${match[2]}` : `-> ${line}`;
}

export function formatAdventureSeed(aiText: string, opts: LonelogFormatOptions): string {
  const axes = cleanAiText(aiText)
    .split("\n")
    .filter(Boolean)
    .map((line) => "  " + toResultAxis(line.replace(/^[-*]\s*/, "")))
    .join("\n");
  const notation = `tbl: Adventure Seed\n${axes}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

export function formatCharacter(aiText: string, _opts: LonelogFormatOptions): string {
  return cleanAiText(aiText);
}
