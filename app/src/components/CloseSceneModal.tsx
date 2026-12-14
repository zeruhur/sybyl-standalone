import { useState } from "react";
import { ThreadState } from "../lib/lonelog/dashboard";

export interface ThreadChange {
  name: string;
  from: string;
  to: string;
}

export interface SceneCloseResult {
  threadChanges: ThreadChange[];
  chaosFactor: number;
}

interface CloseSceneModalProps {
  /** The scene being closed (`S7`), if the cursor is in one. */
  sceneLabel?: string;
  openThreads: ThreadState[];
  chaosFactor: number;
  onConfirm: (result: SceneCloseResult) => void;
  onCancel: () => void;
}

type ThreadChoice = "keep" | "close" | "other";

/** End-of-scene review: each open thread kept, closed or moved to another state, and the Chaos
 * Factor nudged. Nothing changes unless the player picks it. */
export default function CloseSceneModal({ sceneLabel, openThreads, chaosFactor, onConfirm, onCancel }: CloseSceneModalProps) {
  const [choices, setChoices] = useState<Record<string, ThreadChoice>>({});
  const [otherStates, setOtherStates] = useState<Record<string, string>>({});
  const [cfStep, setCfStep] = useState(0);
  const nextCf = Math.min(9, Math.max(1, chaosFactor + cfStep));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const threadChanges: ThreadChange[] = [];
    for (const thread of openThreads) {
      const choice = choices[thread.name] ?? "keep";
      const to = choice === "close" ? "Closed" : choice === "other" ? (otherStates[thread.name] ?? "").trim() : "";
      if (to && to !== thread.state) threadChanges.push({ name: thread.name, from: thread.state, to });
    }
    onConfirm({ threadChanges, chaosFactor: nextCf });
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

          <h3>Chaos Factor</h3>
          <div className="close-scene-cf" role="radiogroup" aria-label="Chaos Factor change">
            {[-1, 0, 1].map((step) => (
              <button
                type="button"
                key={step}
                role="radio"
                aria-checked={cfStep === step}
                className={cfStep === step ? "active" : undefined}
                onClick={() => setCfStep(step)}
              >
                {step === 0 ? `Keep ${chaosFactor}` : `${step > 0 ? "+1" : "−1"} → ${Math.min(9, Math.max(1, chaosFactor + step))}`}
              </button>
            ))}
          </div>
          <p className="close-scene-hint">Lower it if the scene went the PC's way, raise it if it got out of hand.</p>

          <div className="modal-actions">
            <button type="button" onClick={onCancel}>Cancel</button>
            <button type="submit">Close scene</button>
          </div>
        </form>
      </div>
    </div>
  );
}
