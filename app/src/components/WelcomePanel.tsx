import { BookOpen, FilePlus, FolderOpen, Sparkles } from "lucide-react";

interface WelcomePanelProps {
  /** No vault chosen yet. */
  noVault: boolean;
  /** The vault holds no notes. */
  emptyVault: boolean;
  /** Android picks its own vault folder, so there's nothing to choose. */
  canChooseVault: boolean;
  onChooseVault: () => void;
  onSample: () => void;
  onNewNote: () => void;
  onOpenGuide: () => void;
}

/** What the editor area shows with no note open. A first run (no vault, or an empty one) gets a
 * welcome with the sample campaign; otherwise just a hint and the same shortcuts. */
export default function WelcomePanel({ noVault, emptyVault, canChooseVault, onChooseVault, onSample, onNewNote, onOpenGuide }: WelcomePanelProps) {
  if (!noVault && !emptyVault) {
    return (
      <div className="empty-state">
        <div className="welcome-quiet">
          <p>Select a note from the sidebar to begin.</p>
          <div className="welcome-actions">
            <button onClick={onNewNote}><FilePlus size={15} /> New note</button>
            <button onClick={onSample}><Sparkles size={15} /> Add the sample campaign</button>
            <button onClick={onOpenGuide}><BookOpen size={15} /> User Guide</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="empty-state">
      <div className="welcome">
        <h1>Welcome to Sybyl</h1>
        <p>
          Sybyl keeps the log of your solo roleplaying games in Lonelog notation, with dice, oracles, cards and
          tables at hand, and an optional AI that answers as a neutral game master. It works with any game system.
        </p>
        {noVault ? (
          <>
            <p>
              Your notes live as plain Markdown files in a folder you choose, your <em>vault</em>. Nothing leaves
              your computer unless you run an AI command.
            </p>
            <div className="welcome-actions">
              {canChooseVault && (
                <button className="welcome-primary" onClick={onChooseVault}><FolderOpen size={15} /> Choose a vault folder</button>
              )}
              <button onClick={onOpenGuide}><BookOpen size={15} /> User Guide</button>
            </div>
          </>
        ) : (
          <>
            <p>
              The quickest way to see how it works is the sample campaign: a short mystery already played for three
              scenes, with rolls, oracle questions, threads, clocks and character stats. Look around, then play on.
            </p>
            <div className="welcome-actions">
              <button className="welcome-primary" onClick={onSample}><Sparkles size={15} /> Open the sample campaign</button>
              <button onClick={onNewNote}><FilePlus size={15} /> Start my own</button>
              <button onClick={onOpenGuide}><BookOpen size={15} /> User Guide</button>
            </div>
            <p className="welcome-hint">
              AI commands need an API key (gear icon, top right). The Toolkit, Dashboard and everything else work
              without one.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
