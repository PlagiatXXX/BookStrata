// src/features/book-match/components/BookMatchIndicator.spec.tsx
// Индикатор совместимости (§5): три состояния — ДНК, ручная настройка, «не рассчитано».
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const dnaMock = vi.hoisted(() => ({
  dna: null as { archetypeName: string; axes: Record<string, number> } | null,
}));

vi.mock("@/hooks/useMyReadingDna", () => ({
  useMyReadingDna: () => ({ dna: dnaMock.dna }),
}));

vi.mock("../hooks/useStoredMood", () => ({
  readStoredMood: vi.fn(() => ({})),
}));

import { BookMatchIndicator } from "./BookMatchIndicator";
import { readStoredMood } from "../hooks/useStoredMood";
import type { ReadingProfile, UserMood } from "../domain/types";

const BOOK: ReadingProfile = {
  storyFocus: 20,
  emotionalWeight: 30,
  pace: 80,
  darkness: 90,
  scope: 50,
  complexity: 60,
  confidence: {
    storyFocus: 0.9,
    emotionalWeight: 0.9,
    pace: 0.9,
    darkness: 0.9,
    scope: 0.9,
    complexity: 0.9,
  },
  source: "ai",
};

const AXES = {
  storyFocus: 20,
  emotionalWeight: 30,
  pace: 80,
  darkness: 90,
  scope: 50,
  complexity: 60,
};

describe("BookMatchIndicator", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dnaMock.dna = null;
    vi.mocked(readStoredMood).mockReturnValue({} as UserMood);
  });

  afterEach(() => {
    document.getElementById("book-match")?.remove();
  });

  it("без расчёта индикатор скрыт (§5)", () => {
    const { container } = render(<BookMatchIndicator book={BOOK} />);
    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("button", { name: /bookmatch/i }),
    ).toBeNull();
  });

  it("с ДНК показывает процент, архетип и спокойную подпись", () => {
    dnaMock.dna = { archetypeName: "Искатель", axes: AXES };
    render(<BookMatchIndicator book={BOOK} />);

    const button = screen.getByRole("button", { name: /Книжное ДНК/i });
    expect(button).toHaveAttribute("aria-controls", "book-match");
    // Подпись уровня из варианта bookPage — на «вы», без капса
    expect(screen.getByText("Идеально вам подходит")).toBeInTheDocument();
    expect(button.getAttribute("aria-label")).toMatch(/\d+ из 100/);
  });

  it("с ручной настройкой помечает источник иначе", () => {
    vi.mocked(readStoredMood).mockReturnValue(AXES as UserMood);
    render(<BookMatchIndicator book={BOOK} />);

    expect(
      screen.getByText(/Настройка вручную/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /настройка вручную/i }),
    ).toBeInTheDocument();
  });

  it("клик прокручивает к блоку BookMatch", () => {
    vi.useFakeTimers();
    dnaMock.dna = { archetypeName: "Искатель", axes: AXES };
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="book-match"></div>',
    );
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;

    render(<BookMatchIndicator book={BOOK} />);
    fireEvent.click(screen.getByRole("button", { name: /bookmatch/i }));

    expect(spy).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("клик без блока BookMatch не падает и ничего не прокручивает", () => {
    dnaMock.dna = { archetypeName: "Искатель", axes: AXES };
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;

    render(<BookMatchIndicator book={BOOK} />);
    fireEvent.click(screen.getByRole("button", { name: /bookmatch/i }));

    expect(spy).not.toHaveBeenCalled();
  });

  it("уважает prefers-reduced-motion и не включает плавную прокрутку", () => {
    dnaMock.dna = { archetypeName: "Искатель", axes: AXES };
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="book-match"></div>',
    );
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;

    render(<BookMatchIndicator book={BOOK} />);
    fireEvent.click(screen.getByRole("button", { name: /bookmatch/i }));

    expect(spy).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    window.matchMedia = originalMatchMedia;
  });

  it("с ДНК без названия архетипа обходится без кавычек", () => {
    dnaMock.dna = { archetypeName: "", axes: AXES };
    render(<BookMatchIndicator book={BOOK} />);

    expect(screen.getByText(/Ваше Книжное ДНК/i)).toBeInTheDocument();
  });

  it("без профиля книги не рендерится", () => {
    const { container } = render(<BookMatchIndicator book={null} />);
    expect(container.firstChild).toBeNull();
  });
});
