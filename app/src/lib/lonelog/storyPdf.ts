import { parseInline, StoryBlock, StoryDocument } from "./story";

/** pdfmake's document definition, typed loosely: only the shapes used here. */
export type PdfContent = Record<string, unknown> | string | PdfContent[];
export interface PdfDefinition {
  info: { title: string };
  pageSize: string;
  pageMargins: number[];
  content: PdfContent[];
  styles: Record<string, Record<string, unknown>>;
  defaultStyle: Record<string, unknown>;
  footer: (current: number, total: number) => PdfContent;
}

const ACCENT = "#6b4fa8";
const MUTED = "#6f6a62";
const CODE_BG = "#f1eee8";
const TAG = /(\[#?[A-Z][A-Za-z]*:[^\]\n]*\])/;

/** A line of notation as literal text, tags dimmed. */
function codeLine(text: string): PdfContent[] {
  return text
    .split(TAG)
    .filter(Boolean)
    .map((part) => (TAG.test(part) ? { text: part, color: MUTED } : part));
}

/** Consecutive beats and tag lines as one code block: a monospaced box, like the fenced block they
 * were logged in. */
function codeBlock(lines: StoryBlock[]): PdfContent {
  const stack: PdfContent[] = [];
  for (const b of lines) {
    if (b.kind === "tags") stack.push({ text: codeLine(b.text) });
    if (b.kind !== "beat") continue;
    stack.push({ text: [{ text: b.symbol, color: ACCENT, bold: true }, " ", ...codeLine(b.text)] });
    for (const line of b.detail) stack.push({ text: ["  ", ...codeLine(line)] });
  }
  return {
    style: "code",
    table: { widths: ["*"], body: [[{ stack, fillColor: CODE_BG }]] },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingLeft: () => 8,
      paddingRight: () => 8,
      paddingTop: () => 6,
      paddingBottom: () => 6
    }
  };
}

function inline(text: string): PdfContent[] {
  return parseInline(text).map((run) => {
    if (run.tag) return { text: run.text, color: MUTED, fontSize: 9 };
    const out: Record<string, unknown> = { text: run.text };
    if (run.bold) out.bold = true;
    if (run.italic) out.italics = true;
    if (run.code) out.color = MUTED;
    return out;
  });
}

function block(b: StoryBlock, title: string): PdfContent | null {
  switch (b.kind) {
    case "heading":
      if (b.level === 1 && b.text === title) return null;
      return { text: b.text, style: b.level <= 2 ? "session" : "subheading" };
    case "scene":
      return {
        style: "scene",
        text: [{ text: b.label, color: ACCENT, bold: true }, ...(b.description ? [{ text: `  ${b.description}`, italics: true }] : [])]
      };
    case "paragraph":
      return { text: inline(b.text), style: "paragraph" };
    case "action":
      return { text: inline(b.text), style: "action" };
    case "beat":
    case "tags":
      return codeBlock([b]);
    case "rule":
      return { canvas: [{ type: "line", x1: 150, y1: 0, x2: 365, y2: 0, lineWidth: 0.5, lineColor: MUTED }], margin: [0, 10, 0, 10] };
  }
}

/** The journal as a pdfmake document: a title page, then the log as a book. */
export function storyToPdfDefinition(doc: StoryDocument): PdfDefinition {
  const content: PdfContent[] = [
    { text: doc.title, style: "title" },
    ...doc.facts.map((fact) => ({ text: fact, style: "fact" })),
    { text: "", pageBreak: "after" }
  ];
  let code: StoryBlock[] = [];
  const flushCode = () => {
    if (code.length) content.push(codeBlock(code));
    code = [];
  };
  for (const b of doc.blocks) {
    if (b.kind === "beat" || b.kind === "tags") {
      code.push(b);
      continue;
    }
    flushCode();
    const out = block(b, doc.title);
    if (out) content.push(out);
  }
  flushCode();
  return {
    info: { title: doc.title },
    pageSize: "A5",
    pageMargins: [48, 54, 48, 54],
    content,
    defaultStyle: { font: "Roboto", fontSize: 10.5, lineHeight: 1.25 },
    styles: {
      title: { fontSize: 26, bold: true, alignment: "center", margin: [0, 140, 0, 18] },
      fact: { fontSize: 10, color: MUTED, alignment: "center", margin: [0, 2, 0, 0] },
      session: { fontSize: 16, bold: true, margin: [0, 18, 0, 8] },
      subheading: { fontSize: 12.5, bold: true, margin: [0, 12, 0, 6] },
      scene: { fontSize: 12, margin: [0, 14, 0, 6] },
      paragraph: { margin: [0, 0, 0, 7], alignment: "justify" },
      action: { italics: true, margin: [10, 0, 0, 7] },
      code: { font: "Courier", fontSize: 8.5, lineHeight: 1.15, margin: [0, 2, 0, 9] }
    },
    footer: (current, total) =>
      current === 1 ? "" : { text: `${current} / ${total}`, alignment: "center", fontSize: 8, color: MUTED, margin: [0, 20, 0, 0] }
  };
}

/** Renders the journal to PDF bytes. pdfmake and its fonts (about 1 MB) load only when needed. */
export async function renderStoryPdf(doc: StoryDocument): Promise<Uint8Array> {
  const [{ default: pdfMake }, { default: vfs }, { default: courier }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
    // A PDF standard font: monospaced for code blocks, with no font file to embed.
    import("pdfmake/build/standard-fonts/Courier")
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  pdfMake.addFontContainer(courier);
  const buffer = await pdfMake.createPdf(storyToPdfDefinition(doc)).getBuffer();
  return new Uint8Array(buffer);
}
