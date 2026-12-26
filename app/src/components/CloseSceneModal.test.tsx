// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import CloseSceneModal from "./CloseSceneModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(storyRange?: string) {
  const onConfirm = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  act(() => createRoot(host).render(
    <CloseSceneModal sceneLabel="S3" openThreads={[]} storyRange={storyRange} onConfirm={onConfirm} onCancel={vi.fn()} />
  ));
  const submit = () => act(() => host.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
  return { host, onConfirm, submit, box: host.querySelector<HTMLInputElement>("input[type=checkbox]") };
}

it("updates the story so far only when the player ticks it", () => {
  const untouched = render("S2-S3");
  expect(untouched.host.textContent).toContain("Add S2-S3 to the summary");
  untouched.submit();
  expect(untouched.onConfirm).toHaveBeenCalledWith({ threadChanges: [], updateStory: false });

  const ticked = render("S3");
  act(() => ticked.box!.click());
  ticked.submit();
  expect(ticked.onConfirm).toHaveBeenCalledWith({ threadChanges: [], updateStory: true });
});

it("doesn't offer it with nothing to add", () => {
  expect(render().box).toBeNull();
});
