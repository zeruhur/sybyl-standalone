import { Check, X } from "lucide-react";
import { ThreadProposal } from "../lib/lonelog/threads";

interface ThreadProposalsProps {
  proposals: ThreadProposal[];
  disabled: boolean;
  onAccept: (proposal: ThreadProposal) => void;
  onDismiss: (proposal: ThreadProposal) => void;
}

/** Threads the last answer suggests opening or closing, above the composer. Nothing is logged until
 * the player confirms. */
export default function ThreadProposals({ proposals, disabled, onAccept, onDismiss }: ThreadProposalsProps) {
  if (proposals.length === 0) return null;
  return (
    <div className="thread-proposals" role="group" aria-label="Suggested thread changes">
      {proposals.map((p) => {
        const verb = p.action === "open" ? "Open" : "Close";
        return (
          <div className="thread-proposal" key={`${p.action}:${p.name}`}>
            <span className="thread-proposal-text">
              {verb} thread: <strong>{p.name}</strong>
            </span>
            <button disabled={disabled} onClick={() => onAccept(p)} title={`${verb} this thread in the log`}>
              <Check size={13} /> {verb}
            </button>
            <button className="icon-button" onClick={() => onDismiss(p)} title="Dismiss" aria-label={`Dismiss: ${p.name}`}>
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
