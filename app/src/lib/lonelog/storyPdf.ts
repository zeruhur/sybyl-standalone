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
      return {
        style: "beat",
        stack: [
          { text: [{ text: `${b.symbol} `, color: ACCENT, bold: true }, ...inline(b.text)] },
          ...b.detail.map((line) => ({ text: inline(line), margin: [14, 0, 0, 0] }))
        ]
      };
    case "tags":
      return { text: b.text, style: "tags" };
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
  for (const b of doc.blocks) {
    const out = block(b, doc.title);
    if (out) content.push(out);
  }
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
      beat: { fontSize: 9.5, margin: [0, 0, 0, 2] },
      tags: { fontSize: 8.5, color: MUTED, margin: [0, 0, 0, 3] }
    },
    footer: (current, total) =>
      current === 1 ? "" : { text: `${current} / ${total}`, alignment: "center", fontSize: 8, color: MUTED, margin: [0, 20, 0, 0] }
  };
}

/** Renders the journal to PDF bytes. pdfmake and its fonts (about 1 MB) load only when needed. */
export async function renderStoryPdf(doc: StoryDocument): Promise<Uint8Array> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts")
  ]);
  pdfMake.addVirtualFileSystem(vfs);
  const buffer = await pdfMake.createPdf(storyToPdfDefinition(doc)).getBuffer();
  return new Uint8Array(buffer);
}
