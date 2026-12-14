import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { EditorView } from "@codemirror/view";
import { extractOutline, sceneAtLine } from "../lib/lonelog/outline";

export interface SceneIndexHandle {
  /** Re-reads the cursor's line so the scene it's in is highlighted. */
  sync: () => void;
}

interface SceneIndexPanelProps {
  body: string;
  getView: () => EditorView | null;
  /** Called after a jump (the bottom sheet closes on narrow screens, to show the editor). */
  onJumped?: () => void;
}

/** The note's sessions and scenes; clicking one moves the cursor to it and scrolls it to the top.
 * Owns the cursor line behind `sync()`, like the heading picker, so cursor moves re-render only
 * this panel. */
const SceneIndexPanel = forwardRef<SceneIndexHandle, SceneIndexPanelProps>(function SceneIndexPanel({ body, getView, onJumped }, ref) {
  const outline = useMemo(() => extractOutline(body), [body]);
  const [cursorLine, setCursorLine] = useState(0);

  useImperativeHandle(ref, () => ({
    sync() {
      const view = getView();
      if (view) setCursorLine(view.state.doc.lineAt(view.state.selection.main.head).number);
    }
  }));

  // The panel mounts when the drawer opens, after the cursor last moved.
  useEffect(() => {
    const view = getView();
    if (view) setCursorLine(view.state.doc.lineAt(view.state.selection.main.head).number);
  }, [getView, body]);

  const current = sceneAtLine(outline, cursorLine);

  function jump(lineNumber: number) {
    const view = getView();
    if (!view) return;
    const line = view.state.doc.line(Math.min(lineNumber, view.state.doc.lines));
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: "start", yMargin: 24 })
    });
    view.focus();
    setCursorLine(line.number);
    onJumped?.();
  }

  if (outline.length === 0) {
    return (
      <div className="dashboard-empty">
        No scenes yet. Scene headers look like <code>### S1 *Description*</code>, sessions like{" "}
        <code>## Session 1</code>.
      </div>
    );
  }

  return (
    <nav className="scene-index" aria-label="Scenes">
      {outline.map((entry) =>
        entry.kind === "session" ? (
          <button key={entry.line} className="scene-index-session" onClick={() => jump(entry.line)}>
            {entry.label}
          </button>
        ) : (
          <button
            key={entry.line}
            className={`scene-index-scene${current?.line === entry.line ? " active" : ""}`}
            aria-current={current?.line === entry.line ? "location" : undefined}
            onClick={() => jump(entry.line)}
          >
            <span className="scene-index-label">{entry.label}</span>
            <span className="scene-index-desc">{entry.description || "—"}</span>
          </button>
        )
      )}
    </nav>
  );
});

export default SceneIndexPanel;
