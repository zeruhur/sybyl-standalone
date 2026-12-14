import { useMemo } from "react";
import { Minus, Plus } from "lucide-react";
import { extractDashboard, PcState, ProgressState, ThreadState } from "../lib/lonelog/dashboard";
import { counterStepTag, CounterType, pcStatTag, threadStateTag } from "../lib/lonelog/tagActions";

interface DashboardPanelProps {
  body: string;
  /** True while a generation runs: nothing is written to the log then. */
  disabled: boolean;
  /** Adds a tag line to the end of the log. The panel reads its state back from the log. */
  onLog: (line: string) => void;
  onNewElement: (type: CounterType | "Thread") => void;
}

function StepButtons({ label, disabled, canDown, canUp, onStep }: {
  label: string;
  disabled: boolean;
  canDown: boolean;
  canUp: boolean;
  onStep: (delta: number) => void;
}) {
  return (
    <span className="dashboard-steps">
      <button className="icon-button" disabled={disabled || !canDown} onClick={() => onStep(-1)} title={`${label} −1`} aria-label={`${label} minus one`}>
        <Minus size={13} />
      </button>
      <button className="icon-button" disabled={disabled || !canUp} onClick={() => onStep(1)} title={`${label} +1`} aria-label={`${label} plus one`}>
        <Plus size={13} />
      </button>
    </span>
  );
}

function ProgressRow({ type, item, disabled, onLog }: { type: CounterType; item: ProgressState; disabled: boolean; onLog: (line: string) => void }) {
  const pct = item.total > 0 ? Math.min(100, Math.round((item.current / item.total) * 100)) : 0;
  return (
    <div className="dashboard-progress-row">
      <div className="dashboard-progress-label">
        <span>{item.name}</span>
        <span className="dashboard-progress-value">
          {item.current}/{item.total}
          <StepButtons
            label={item.name}
            disabled={disabled}
            canDown={item.current > 0}
            canUp={item.current < item.total}
            onStep={(delta) => onLog(counterStepTag(type, item.name, delta))}
          />
        </span>
      </div>
      <div className="dashboard-progress-bar">
        <div className="dashboard-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ThreadRow({ thread, closed, disabled, onLog }: { thread: ThreadState; closed: boolean; disabled: boolean; onLog: (line: string) => void }) {
  const next = closed ? "Open" : "Closed";
  return (
    <div className="dashboard-thread-row">
      <span className="dashboard-thread-name">{thread.name}</span>
      <span className={`dashboard-thread-state ${closed ? "dashboard-thread-closed" : "dashboard-thread-open"}`}>{thread.state}</span>
      <button
        className="dashboard-thread-action"
        disabled={disabled}
        onClick={() => onLog(threadStateTag(thread.name, thread.state, next))}
        title={`Log ${threadStateTag(thread.name, thread.state, next)}`}
      >
        {closed ? "Reopen" : "Close"}
      </button>
    </div>
  );
}

function PcCard({ pc, disabled, onLog }: { pc: PcState; disabled: boolean; onLog: (line: string) => void }) {
  return (
    <div className="dashboard-pc">
      <div className="dashboard-pc-name">{pc.name}</div>
      {pc.stats.length === 0 && <div className="dashboard-empty">No numeric stats yet.</div>}
      {pc.stats.map((stat) => (
        <div className="dashboard-thread-row" key={stat.label}>
          <span className="dashboard-thread-name">{stat.label}</span>
          <span className="dashboard-progress-value">
            {stat.value}
            <StepButtons
              label={`${pc.name} ${stat.label}`}
              disabled={disabled}
              canDown
              canUp
              onStep={(delta) => onLog(pcStatTag(pc.name, stat.label, delta))}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

function SectionHeader({ title, newLabel, disabled, onNew }: { title: string; newLabel: string; disabled: boolean; onNew: () => void }) {
  return (
    <div className="dashboard-section-header">
      <h4>{title}</h4>
      <button className="icon-button" disabled={disabled} onClick={onNew} title={newLabel} aria-label={newLabel}>
        <Plus size={14} />
      </button>
    </div>
  );
}

/** Threads, clocks, tracks, timers and PC stats, replayed from the log's tags. Every control logs a
 * tag at the end of the note, so the log stays the only record of state. */
export default function DashboardPanel({ body, disabled, onLog, onNewElement }: DashboardPanelProps) {
  const dashboard = useMemo(() => extractDashboard(body), [body]);
  const isClosed = (t: ThreadState) => t.state.toLowerCase() === "closed";
  const openThreads = dashboard.threads.filter((t) => !isClosed(t));
  const closedThreads = dashboard.threads.filter(isClosed);

  return (
    <div className="dashboard-panel">
      {dashboard.pcs.length > 0 && (
        <div className="dashboard-section">
          <h4>Characters</h4>
          {dashboard.pcs.map((pc) => (
            <PcCard key={pc.name} pc={pc} disabled={disabled} onLog={onLog} />
          ))}
        </div>
      )}
      <div className="dashboard-section">
        <SectionHeader title="Threads" newLabel="New thread" disabled={disabled} onNew={() => onNewElement("Thread")} />
        {dashboard.threads.length === 0 && <div className="dashboard-empty">No threads tagged yet.</div>}
        {openThreads.map((t) => (
          <ThreadRow key={t.name} thread={t} closed={false} disabled={disabled} onLog={onLog} />
        ))}
        {closedThreads.length > 0 && (
          <details className="dashboard-closed-threads">
            <summary>{closedThreads.length} closed</summary>
            {closedThreads.map((t) => (
              <ThreadRow key={t.name} thread={t} closed disabled={disabled} onLog={onLog} />
            ))}
          </details>
        )}
      </div>
      <div className="dashboard-section">
        <SectionHeader title="Clocks" newLabel="New clock" disabled={disabled} onNew={() => onNewElement("Clock")} />
        {dashboard.clocks.length === 0 && <div className="dashboard-empty">No clocks tagged yet.</div>}
        {dashboard.clocks.map((c) => (
          <ProgressRow key={c.name} type="Clock" item={c} disabled={disabled} onLog={onLog} />
        ))}
      </div>
      <div className="dashboard-section">
        <SectionHeader title="Tracks" newLabel="New track" disabled={disabled} onNew={() => onNewElement("Track")} />
        {dashboard.tracks.length === 0 && <div className="dashboard-empty">No tracks tagged yet.</div>}
        {dashboard.tracks.map((t) => (
          <ProgressRow key={t.name} type="Track" item={t} disabled={disabled} onLog={onLog} />
        ))}
      </div>
      <div className="dashboard-section">
        <SectionHeader title="Timers" newLabel="New timer" disabled={disabled} onNew={() => onNewElement("Timer")} />
        {dashboard.timers.length === 0 && <div className="dashboard-empty">No timers tagged yet.</div>}
        {dashboard.timers.map((t) => (
          <div className="dashboard-thread-row" key={t.name}>
            <span className="dashboard-thread-name">{t.name}</span>
            <span className="dashboard-progress-value">
              {t.current}
              <StepButtons
                label={t.name}
                disabled={disabled}
                canDown={t.current > 0}
                canUp
                onStep={(delta) => onLog(counterStepTag("Timer", t.name, delta))}
              />
            </span>
          </div>
        ))}
      </div>
      {dashboard.other.length > 0 && (
        <div className="dashboard-section">
          <h4>Other tags</h4>
          {dashboard.other.map((o) => (
            <div className="dashboard-other-row" key={`${o.type}:${o.name}`}>
              <code>{o.text}</code>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
