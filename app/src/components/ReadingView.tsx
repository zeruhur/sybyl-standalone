import { Fragment, useMemo } from "react";
import { BEAT_LABELS, buildStory, parseInline, StoryBlock, StoryMode } from "../lib/lonelog/story";
import { NoteFrontMatter } from "../lib/types";

interface ReadingViewProps {
  body: string;
  fm: NoteFrontMatter;
  fallbackTitle: string;
  mode: StoryMode;
  onModeChange: (mode: StoryMode) => void;
}

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((run, i) => {
        if (run.tag) return <span key={i} className="reading-tag">{run.text}</span>;
        if (run.code) return <code key={i}>{run.text}</code>;
        if (run.bold) return <strong key={i}>{run.text}</strong>;
        if (run.italic) return <em key={i}>{run.text}</em>;
        return <Fragment key={i}>{run.text}</Fragment>;
      })}
    </>
  );
}

function Block({ block, title }: { block: StoryBlock; title: string }) {
  switch (block.kind) {
    case "heading": {
      if (block.level === 1 && block.text === title) return null;
      const Tag = block.level <= 2 ? "h2" : "h3";
      return <Tag className="reading-heading">{block.text}</Tag>;
    }
    case "scene":
      return (
        <h3 className="reading-scene">
          <span className="reading-scene-label">{block.label}</span>
          {block.description && <em> {block.description}</em>}
        </h3>
      );
    case "paragraph":
      return <p><Inline text={block.text} /></p>;
    case "action":
      return <p className="reading-action"><Inline text={block.text} /></p>;
    case "beat":
      return (
        <div className={`reading-beat reading-beat-${BEAT_LABELS[block.symbol]?.toLowerCase() ?? "other"}`}>
          <span className="reading-beat-symbol" title={BEAT_LABELS[block.symbol]}>{block.symbol}</span>
          <span>
            <Inline text={block.text} />
            {block.detail.map((line, i) => (
              <span className="reading-beat-detail" key={i}><Inline text={line} /></span>
            ))}
          </span>
        </div>
      );
    case "tags":
      return <div className="reading-tags">{block.text}</div>;
    case "rule":
      return <hr />;
  }
}

/** Reading mode: the log as a formatted journal, read-only, in place of the editor. "Story" keeps
 * only the narrative; "With notation" keeps every beat and tag. */
export default function ReadingView({ body, fm, fallbackTitle, mode, onModeChange }: ReadingViewProps) {
  const doc = useMemo(() => buildStory(body, fm, fallbackTitle, mode), [body, fm, fallbackTitle, mode]);
  return (
    <div className="reading-host">
      <div className="reading-mode-switch" role="radiogroup" aria-label="What to show">
        <button role="radio" aria-checked={mode === "story"} className={mode === "story" ? "active" : ""} onClick={() => onModeChange("story")}>
          Story
        </button>
        <button role="radio" aria-checked={mode === "notation"} className={mode === "notation" ? "active" : ""} onClick={() => onModeChange("notation")}>
          With notation
        </button>
      </div>
      <article className="reading-page">
        <h1>{doc.title}</h1>
        {doc.facts.length > 0 && <p className="reading-facts">{doc.facts.join(" · ")}</p>}
        {doc.blocks.length === 0 && <p className="reading-empty">Nothing to read yet.</p>}
        {doc.blocks.map((block, i) => <Block key={i} block={block} title={doc.title} />)}
      </article>
    </div>
  );
}
