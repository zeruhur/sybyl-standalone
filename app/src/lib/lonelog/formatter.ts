import { OPTION_LABEL } from "./beats";

export interface LonelogFormatOptions {
  wrapInCodeBlock: boolean;
  sceneId?: string;
}

function fence(content: string): string {
  return `\`\`\`\n${content}\n\`\`\``;
}

function cleanAiText(text: string): string {
  return text.replace(/^>\s*/gm, "").trim();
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
  const consequence = cleanAiText(aiConsequence)
    .split("\n")
    .filter(Boolean)
    .map((line) => (line.startsWith("=>") ? line : `=> ${line}`))
    .join("\n");
  const rollLine = roll.trim() ? `\nd: ${roll}` : "";
  const notation = `@ ${action}${rollLine}\n${consequence}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

export function formatAskOracle(
  question: string,
  oracleResult: string,
  aiInterpretation: string,
  opts: LonelogFormatOptions
): string {
  const interpretation = cleanAiText(aiInterpretation)
    .split("\n")
    .filter(Boolean)
    .map((line) => (line.startsWith("=>") ? line : `=> ${line}`))
    .join("\n");
  const notation = `? ${question}\n-> ${oracleResult}\n${interpretation}`;
  return opts.wrapInCodeBlock ? fence(notation) : notation;
}

export function formatInterpretOracle(
  aiInterpretation: string,
  opts: LonelogFormatOptions
): string {
  const interpretation = cleanAiText(aiInterpretation)
    .split("\n")
    .filter(Boolean)
    .map((line) => (line.startsWith("=>") ? line : `=> ${line}`))
    .join("\n");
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
