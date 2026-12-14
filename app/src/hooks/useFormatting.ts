import { RefObject } from "react";
import type { EditorView } from "@codemirror/view";
import type { FormatToolbarProps } from "../components/FormatToolbar";
import { getHeadingLevel, insertAtCursor, insertFootnote, setHeadingLevel, togglePrefixLine, wrapSelection } from "../lib/editorUtils";
import { ModalsApi } from "./useModals";

/** Markdown formatting actions on the editor, as FormatToolbar's props (the selection bubble uses
 * a subset). */
export function useFormatting(
  editorViewRef: RefObject<EditorView | null>,
  modals: ModalsApi
): Omit<FormatToolbarProps, "headingPickerRef"> {
  /** Runs `action` on the editor view, if one is mounted. */
  function withView(action: (view: EditorView) => void) {
    return () => {
      const view = editorViewRef.current;
      if (view) action(view);
    };
  }

  /** Asks for a URL, then wraps the selection as a link or image. */
  function wrapWithUrl(title: string, label: string, before: string) {
    return withView((view) => {
      modals.openModal(title, [{ key: "url", label, placeholder: "https://..." }], (values) => {
        modals.closeModal();
        const url = values.url?.trim();
        if (url) wrapSelection(view, before, `](${url})`);
      });
    });
  }

  return {
    onBold: withView((view) => wrapSelection(view, "**", "**")),
    onItalic: withView((view) => wrapSelection(view, "*", "*")),
    onStrikethrough: withView((view) => wrapSelection(view, "~~", "~~")),
    onCode: withView((view) => wrapSelection(view, "`", "`")),
    onCodeBlock: withView((view) => wrapSelection(view, "```\n", "\n```")),
    onHeading: (level: number) => withView((view) => setHeadingLevel(view, level))(),
    getHeadingLevel: () => (editorViewRef.current ? getHeadingLevel(editorViewRef.current) : 0),
    onBlockquote: withView((view) => togglePrefixLine(view, "> ")),
    onBulletList: withView((view) => togglePrefixLine(view, "- ")),
    onNumberedList: withView((view) => togglePrefixLine(view, "1. ")),
    onTaskList: withView((view) => togglePrefixLine(view, "- [ ] ")),
    onLink: wrapWithUrl("Insert Link", "URL", "["),
    onImage: wrapWithUrl("Insert Image", "Image URL", "!["),
    onTable: withView((view) => insertAtCursor(view, "| Header | Header |\n| --- | --- |\n| Cell | Cell |")),
    onHorizontalRule: withView((view) => insertAtCursor(view, "---")),
    onFootnote: withView((view) => insertFootnote(view))
  };
}
