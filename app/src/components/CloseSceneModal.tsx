import { useState } from "react";
import { ThreadState } from "../lib/lonelog/dashboard";

export interface ThreadChange {
  name: string;
  from: string;
  to: string;
}

export interface SceneCloseResult {
  threadChanges: ThreadChange[];
  /** The scene being closed, when the player asked to add it to the story so far. */
  updateStory: boolean;
}

interface CloseSceneModalProps {
  /** The scene being closed (`S7`), if the cursor is in one. */
  sceneLabel?: string;
  openThreads: ThreadState[];
  /** The scenes a story-so-far update would add (`S4`, `S4-S7`); undefined when there are none. */
  storyRange?: string;
  onConfirm: (result: SceneCloseResult) => void;
  onCancel: () => void;
}

type ThreadChoice = "keep" | "close" | "other";

/** End-of-scene review: each open thread kept, closed or moved to another state. Nothing changes
 * unless the player picks it. */
export default function CloseSceneModal({ sceneLabel, openThreads, storyRange, onConfirm, onCancel }: CloseSceneModalProps) {
  const [choices, setChoices] = useState<Record<string, ThreadChoice>>({});
  const [otherStates, setOtherStates] = useState<Record<string, string>>({});

  const [updateStory, setUpdateStory] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const threadChanges: ThreadChange[] = [];
    for (const thread of openThreads) {
      const choice = choices[thread.name] ?? "keep";
      const to = choice === "close" ? "Closed" : choice === "other" ? (otherStates[thread.name] ?? "").trim() : "";
      if (to && to !== thread.state) threadChanges.push({ name: thread.name, from: thread.state, to });
    }
    onConfirm({ threadChanges, updateStory });
  }

  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <div className="modal-panel close-scene-modal" onMouseDown={(e) => e.stopPropagation()}>
        <h2>Close scene{sceneLabel ? ` ${sceneLabel}` : ""}</h2>
        <form onSubmit={submit}>
          <h3>Open threads</h3>
          {openThreads.length === 0 && <p className="dashboard-empty">No open threads.</p>}
          {openThreads.map((thread) => {
            const choice = choices[thread.name] ?? "keep";
            return (
              <div className="close-scene-thread" key={thread.name}>
                <span className="close-scene-thread-name" title={thread.name}>{thread.name}</span>
                <select
                  value={choice}
                  onChange={(e) => setChoices((c) => ({ ...c, [thread.name]: e.target.value as ThreadChoice }))}
                  aria-label={`What happens to ${thread.name}`}
                >
                  <option value="keep">Keep ({thread.state})</option>
                  <option value="close">Close</option>
                  <option value="other">Other state…</option>
                </select>
                {choice === "other" && (
                  <input
                    autoFocus
                    placeholder="e.g. Stalled"
                    value={otherStates[thread.name] ?? ""}
                    onChange={(e) => setOtherStates((s) => ({ ...s, [thread.name]: e.target.value.replace(/[\]|\n]/g, "") }))}
                    aria-label={`New state for ${thread.name}`}
                  />
                )}
              </div>
            );
          })}

          {storyRange && (
            <>
              <h3>Story so far</h3>
              <label className="close-scene-story">
                <input type="checkbox" checked={updateStory} onChange={(e) => setUpdateStory(e.target.checked)} />
                <span>Add {storyRange} to the summary the AI reads (one AI request)</span>
              </label>
            </>
          )}

          <div className="modal-actions">
            <button type="button" onClick={onCancel}>Cancel</button>
            <button type="submit">Close scene</button>
          </div>
        </form>
      </div>
    </div>
  );
}
