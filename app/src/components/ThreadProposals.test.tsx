// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import ThreadProposals from "./ThreadProposals";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("confirms or dismisses each proposal", () => {
  const open = { action: "open" as const, name: "Who fled?" };
  const close = { action: "close" as const, name: "The Letter" };
  const onAccept = vi.fn();
  const onDismiss = vi.fn();
  const host = document.createElement("div");
  act(() => createRoot(host).render(
    <ThreadProposals proposals={[open, close]} disabled={false} onAccept={onAccept} onDismiss={onDismiss} />
  ));
  const buttons = [...host.querySelectorAll("button")];
  act(() => buttons[0].click());
  expect(onAccept).toHaveBeenCalledWith(open);
  act(() => buttons[3].click());
  expect(onDismiss).toHaveBeenCalledWith(close);
});
