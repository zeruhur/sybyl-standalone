// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import ReadingView from "./ReadingView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const body = "### S1 *Dock*\nRain on the **pier**.\n@ Run d: 2d6=9 -> Hit\n=> He falls\n[N:Jo|hurt]";

function render(mode: "story" | "notation", onModeChange = vi.fn()) {
  const host = document.createElement("div");
  act(() => createRoot(host).render(
    <ReadingView body={body} fm={{ title: "Tale" }} fallbackTitle="n" mode={mode} onModeChange={onModeChange} />
  ));
  return host;
}

describe("ReadingView", () => {
  it("shows only the narrative in story mode", () => {
    const host = render("story");
    expect(host.querySelector("h1")!.textContent).toBe("Tale");
    expect(host.querySelector(".reading-scene")!.textContent).toBe("S1 Dock");
    expect(host.querySelector("strong")!.textContent).toBe("pier");
    expect(host.querySelector(".reading-action")!.textContent).toBe("Run");
    expect(host.textContent).toContain("He falls");
    expect(host.textContent).not.toContain("2d6");
    expect(host.querySelector(".reading-tags")).toBeNull();
  });

  it("shows beats and tags with notation, and switches mode", () => {
    const onModeChange = vi.fn();
    const host = render("notation", onModeChange);
    expect([...host.querySelectorAll(".reading-beat-symbol")].map((e) => e.textContent)).toEqual(["@", "d:", "=>"]);
    expect(host.querySelector(".reading-tags")!.textContent).toBe("[N:Jo|hurt]");
    act(() => (host.querySelector('[role="radio"]') as HTMLButtonElement).click());
    expect(onModeChange).toHaveBeenCalledWith("story");
  });
});
