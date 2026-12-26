// src/components/BookQuestion/BookQuestion.test.tsx
// Инлайн-вопросы (§9.4): показ засчитывается только при видимости,
// ответы уходят в аналитику, «Уже читал» отдельно от «Нет».
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BookQuestion } from "./BookQuestion";
import { answerStorageKey } from "./useBookQuestion";

const trackEvent = vi.fn();
vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: (...args: unknown[]) => trackEvent(...args),
}));

// Управляемый IntersectionObserver: показ засчитываем вручную
let triggerIntersect: (() => void) | null = null;

class FakeObserver {
  cb: IntersectionObserverCallback;
  constructor(cb: IntersectionObserverCallback) {
    this.cb = cb;
    triggerIntersect = () => {
      this.cb(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    };
  }
  observe() {}
  disconnect() {}
  unobserve() {}
  takeRecords() {
    return [];
  }
}

beforeEach(() => {
  trackEvent.mockClear();
  localStorage.clear();
  triggerIntersect = null;
  vi.stubGlobal("IntersectionObserver", FakeObserver);
});

describe("BookQuestion", () => {
  it("не считает показ при рендере страницы", () => {
    render(<BookQuestion id="facts_value" bookId={7} />);
    expect(
      screen.getByText("Узнали что-то новое о книге?"),
    ).toBeInTheDocument();
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it("засчитывает показ, когда вопрос виден, один раз", () => {
    render(<BookQuestion id="facts_value" bookId={7} bookSlug="dune" />);

    act(() => triggerIntersect?.());
    act(() => triggerIntersect?.());

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith("book_question_shown", {
      question: "facts_value",
      bookId: 7,
      bookSlug: "dune",
    });
  });

  it("записывает ответ и больше не спрашивает", () => {
    const { unmount } = render(
      <BookQuestion id="facts_value" bookId={7} variant="B" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Да" }));

    expect(trackEvent).toHaveBeenCalledWith("book_question_answered", {
      question: "facts_value",
      bookId: 7,
      variant: "B",
      answer: "yes",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Спасибо за ответ");
    expect(localStorage.getItem(answerStorageKey("facts_value", 7))).toBe(
      "yes",
    );

    // Повторный визит: ответ помнится на устройстве
    unmount();
    render(<BookQuestion id="facts_value" bookId={7} />);
    expect(screen.queryByRole("button", { name: "Да" })).toBeNull();
  });

  it("в вопросе про гид есть отдельный ответ «Уже читал»", () => {
    render(<BookQuestion id="guide_value" bookId={9} />);

    expect(
      screen.getByText("Помогли определиться с книгой?"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Уже читал" }));

    expect(trackEvent).toHaveBeenCalledWith(
      "book_question_answered",
      expect.objectContaining({ question: "guide_value", answer: "already_read" }),
    );
  });

  it("красит ответы по смыслу: да — зелёный, нет — красный, уже читал — нейтральный", () => {
    render(<BookQuestion id="guide_value" bookId={42} />);

    expect(screen.getByRole("button", { name: "Да" }).className).toContain(
      "bp-success",
    );
    expect(screen.getByRole("button", { name: "Нет" }).className).toContain(
      "bp-error",
    );
    const alreadyRead = screen.getByRole("button", { name: "Уже читал" });
    expect(alreadyRead.getAttribute("data-answer")).toBe("already_read");
    expect(alreadyRead.className).toContain("bp-outline");
    expect(alreadyRead.className).not.toContain("bp-success");
    expect(alreadyRead.className).not.toContain("bp-error");
  });
});
