// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import WelcomePanel from "./WelcomePanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function render(noVault: boolean, emptyVault: boolean, canChooseVault = true) {
  const handlers = { onChooseVault: vi.fn(), onSample: vi.fn(), onNewNote: vi.fn(), onOpenGuide: vi.fn() };
  const host = document.createElement("div");
  act(() => createRoot(host).render(
    <WelcomePanel noVault={noVault} emptyVault={emptyVault} canChooseVault={canChooseVault} {...handlers} />
  ));
  const buttons = [...host.querySelectorAll("button")];
  const click = (label: string) => act(() => buttons.find((b) => b.textContent!.includes(label))!.click());
  return { host, handlers, labels: buttons.map((b) => b.textContent!.trim()), click };
}

describe("WelcomePanel", () => {
  it("asks for a vault first", () => {
    const { labels, handlers, click } = render(true, true);
    expect(labels).toEqual(["Choose a vault folder", "User Guide"]);
    click("Choose a vault");
    expect(handlers.onChooseVault).toHaveBeenCalled();
  });

  it("hides the vault picker where there is none (Android)", () => {
    expect(render(true, true, false).labels).toEqual(["User Guide"]);
  });

  it("offers the sample campaign in an empty vault", () => {
    const { host, handlers, click } = render(false, true);
    expect(host.querySelector("h1")!.textContent).toBe("Welcome to Sybyl");
    click("Open the sample campaign");
    expect(handlers.onSample).toHaveBeenCalled();
  });

  it("is a quiet hint once there are notes", () => {
    const { host, labels } = render(false, false);
    expect(host.querySelector("h1")).toBeNull();
    expect(labels).toEqual(["New note", "Add the sample campaign", "User Guide"]);
  });
});
