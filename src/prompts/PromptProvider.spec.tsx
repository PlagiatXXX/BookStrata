import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROMPT_STATE_KEY } from "./storage";
import {
  PromptProvider,
  usePromptOrchestrator,
} from "./PromptProvider";

vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));
vi.mock("@/lib/analyticsIdentity", () => ({
  getSessionContext: () => ({
    landingPath: "/books/dune",
    referrer: "https://www.google.com/search?q=dune",
    internalNavigation: false,
  }),
}));
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ user: null, isLoading: false }),
}));

function Probe() {
  const { activePrompt, dismissActive, openNow } = usePromptOrchestrator();
  return (
    <div>
      <div data-testid="active">{activePrompt?.id ?? "none"}</div>
      <button type="button" onClick={dismissActive}>
        dismiss
      </button>
      <button type="button" onClick={() => openNow("site_feedback")}>
        manual
      </button>
    </div>
  );
}

function renderApp(entry = "/books/dune") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PromptProvider>
        <Probe />
      </PromptProvider>
    </MemoryRouter>,
  );
}

function advance(seconds: number) {
  act(() => {
    vi.advanceTimersByTime(seconds * 1000);
  });
}

describe("PromptProvider", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the intent survey after engagement on a book landing", () => {
    renderApp();
    advance(20);
    expect(screen.getByTestId("active").textContent).toBe("intent_survey");
  });

  it("uses only one prompt per session", () => {
    renderApp();
    advance(20);
    expect(screen.getByTestId("active").textContent).toBe("intent_survey");

    act(() => {
      screen.getByText("dismiss").click();
    });
    advance(120);
    expect(screen.getByTestId("active").textContent).toBe("none");
  });

  it("honours the global 7-day cooldown", () => {
    const day = 24 * 60 * 60 * 1000;
    localStorage.setItem(
      PROMPT_STATE_KEY,
      JSON.stringify({
        version: 1,
        lastAnyPromptAt: Date.now() - day,
        prompts: {
          intent_survey: {
            lastShownAt: Date.now() - day,
            dismissedAt: null,
            answeredAt: null,
          },
          dna_welcome: {
            lastShownAt: null,
            dismissedAt: null,
            answeredAt: null,
          },
          site_feedback: {
            lastShownAt: null,
            dismissedAt: null,
            answeredAt: null,
          },
        },
      }),
    );
    renderApp();
    advance(30);
    expect(screen.getByTestId("active").textContent).toBe("none");
  });

  it("does not open while another modal dialog is mounted", () => {
    render(
      <MemoryRouter initialEntries={["/books/dune"]}>
        <div role="dialog" aria-modal="true" />
        <PromptProvider>
          <Probe />
        </PromptProvider>
      </MemoryRouter>,
    );
    advance(30);
    expect(screen.getByTestId("active").textContent).toBe("none");
  });

  it("opens manual prompts regardless of caps", () => {
    localStorage.setItem(
      PROMPT_STATE_KEY,
      JSON.stringify({
        version: 1,
        lastAnyPromptAt: Date.now(),
        prompts: {
          intent_survey: {
            lastShownAt: null,
            dismissedAt: null,
            answeredAt: null,
          },
          dna_welcome: {
            lastShownAt: null,
            dismissedAt: null,
            answeredAt: null,
          },
          site_feedback: {
            lastShownAt: null,
            dismissedAt: null,
            answeredAt: null,
          },
        },
      }),
    );
    renderApp();
    act(() => {
      screen.getByText("manual").click();
    });
    expect(screen.getByTestId("active").textContent).toBe("site_feedback");
  });
});
