import { StoryBlock, StoryDocument } from "./story";

const TAG = /\[#?[A-Z][A-Za-z]*:[^\]\n]*\]/g;

/** Tags in prose as inline code, so they read as notation and Markdown leaves their brackets alone. */
function codeTags(text: string): string {
  return text.replace(TAG, (tag) => `\`${tag}\``);
}

function sceneTitle(block: Extract<StoryBlock, { kind: "scene" }>): string {
  return block.description ? `${block.label} · ${block.description}` : block.label;
}

/** The journal as a standalone Markdown file: a title page, then sessions and scenes as headings.
 * Notation (beats, tags) is kept only if the document was built in notation mode. */
export function storyToMarkdown(doc: StoryDocument): string {
  const out: string[] = [`# ${doc.title}`];
  if (doc.facts.length) out.push(doc.facts.map((f) => `*${f}*`).join("  \n"));

  // Consecutive beats and tag lines form one fenced code block, as they're usually logged.
  let notation: string[] = [];
  const flushNotation = () => {
    if (notation.length) out.push(["```", ...notation, "```"].join("\n"));
    notation = [];
  };

  for (const block of doc.blocks) {
    if (block.kind === "beat" || block.kind === "tags") {
      if (block.kind === "tags") notation.push(block.text);
      else {
        notation.push(`${block.symbol} ${block.text}`.trimEnd());
        for (const line of block.detail) notation.push(`  ${line}`);
      }
      continue;
    }
    flushNotation();
    switch (block.kind) {
      case "heading":
        // The note's own top heading usually repeats the title.
        if (block.level === 1 && block.text === doc.title) break;
        out.push(`${"#".repeat(Math.max(2, block.level))} ${block.text}`);
        break;
      case "scene":
        out.push(`### ${sceneTitle(block)}`);
        break;
      case "paragraph":
        out.push(codeTags(block.text));
        break;
      case "action":
        out.push(`*${block.text}*`);
        break;
      case "rule":
        out.push("---");
        break;
    }
  }
  flushNotation();
  return `${out.join("\n\n")}\n`;
}
