import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IntentSurveyCard } from "./IntentSurveyCard";

const answerActive = vi.fn();
const dismissActive = vi.fn();

vi.mock("@/prompts/PromptProvider", () => ({
  usePromptOrchestrator: () => ({
    activePrompt: { id: "intent_survey", instanceId: "test-instance" },
    answerActive,
    dismissActive,
    openNow: vi.fn(),
  }),
}));

function renderCard() {
  return render(
    <IntentSurveyCard bookTitle="Великий Гэтсби" onCreateTierList={vi.fn()} />
  );
}

describe("IntentSurveyCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders an accessible non-modal region", () => {
    renderCard();
    expect(
      screen.getByRole("region", { name: /не будем гадать/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not lock body scroll", () => {
    renderCard();
    expect(document.documentElement.style.overflow).not.toBe("hidden");
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("lists all intent options and reports the answer", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /скачать книгу/i }));
    expect(answerActive).toHaveBeenCalledWith({ intent: "download" });
    expect(screen.getByText(/bookstrata не хранит/i)).toBeInTheDocument();
  });

  it("closes through the orchestrator", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /закрыть опрос/i }));
    expect(dismissActive).toHaveBeenCalledTimes(1);
  });

  it("closes the answered card via «К книге»", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /узнать о книге/i }));
    fireEvent.click(screen.getByRole("button", { name: /к книге/i }));
    expect(dismissActive).toHaveBeenCalledTimes(1);
  });
});
