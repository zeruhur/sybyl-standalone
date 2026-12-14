import { CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { EditorState, Extension } from "@codemirror/state";
import { hoverTooltip } from "@codemirror/view";
import { describeElement, tagAt, tagNameCompletions } from "./lonelog/tagAssist";

/** Hovering a tag shows the element's current state, replayed from the whole log. */
const tagTooltip = hoverTooltip((view, pos) => {
  const line = view.state.doc.lineAt(pos);
  const hovered = tagAt(line.text, pos - line.from, view.state.doc.toString());
  if (!hovered) return null;
  return {
    pos: line.from + hovered.from,
    end: line.from + hovered.to,
    above: true,
    create() {
      const dom = document.createElement("div");
      dom.className = "cm-lonelog-tooltip";
      const title = document.createElement("div");
      title.className = "cm-lonelog-tooltip-title";
      if (!hovered.element) {
        title.textContent = "No state yet";
        dom.append(title);
        return { dom };
      }
      const { title: heading, rows } = describeElement(hovered.element);
      title.textContent = heading;
      dom.append(title);
      for (const row of rows) {
        const div = document.createElement("div");
        div.textContent = row;
        dom.append(div);
      }
      if (rows.length === 0) {
        const div = document.createElement("div");
        div.className = "cm-lonelog-tooltip-empty";
        div.textContent = "No values";
        dom.append(div);
      }
      return { dom };
    }
  };
});

/** While typing a tag's name (`[N:Jo`), suggests the names of existing elements of that type, so a
 * typo doesn't start a second NPC. */
function tagNameSource(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const found = tagNameCompletions(line.text.slice(0, context.pos - line.from), context.state.doc.toString());
  if (!found || found.names.length === 0) return null;
  return {
    from: line.from + found.from,
    options: found.names.map((name) => ({ label: name, type: "variable" })),
    validFor: /^[^\]|\n]*$/
  };
}

/** Lonelog tag help in the editor: state tooltips and name completion. basicSetup already includes
 * the autocompletion UI; this registers the source as global language data, so it also works
 * inside fenced code blocks, where most notation lives. */
export function lonelogAssist(): Extension {
  return [tagTooltip, EditorState.languageData.of(() => [{ autocomplete: tagNameSource }])];
}
