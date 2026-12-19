import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BookInsightsPrompt } from "./BookInsightsPrompt";

describe("BookInsightsPrompt", () => {
  it("после раскрытия показывает кнопку копирования и промпт с книгой и требованием строгого JSON", () => {
    const { container } = render(
      <BookInsightsPrompt
        bookTitle="Дюна"
        bookAuthor="Фрэнк Герберт"
        genre="Научная фантастика"
        tags={["классика", "фантастика"]}
        description="Эпическая сага о пустынной планете Арракис."
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ai-промпт/i }));

    expect(
      screen.getByRole("button", { name: /копировать/i }),
    ).toBeInTheDocument();

    const promptText = container.querySelector("pre")?.textContent ?? "";
    expect(promptText).toContain("Дюна");
    expect(promptText).toContain("строго валидный JSON");
    for (const block of ["terms", "frameworks", "practices", "evidence", "questions"]) {
      expect(promptText).toContain(block);
    }
    expect(promptText).toMatch(/упражнения и практики/i);
    expect(promptText).toMatch(/evidence.*строго `null`/i);
    expect(promptText).toMatch(/никогда не массив/i);
    expect(promptText).toMatch(/массив `\[\]` для `evidence` недопустим/i);
    expect(promptText).toMatch(/до 3 главных вопросов/i);
  });

  it("содержит правило о медицинских рекомендациях для психологии и здоровья", () => {
    const { container } = render(
      <BookInsightsPrompt
        bookTitle="Тревога"
        bookAuthor="Автор"
        genre="Психология"
        tags={[]}
        description=""
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ai-промпт/i }));
    const promptText = container.querySelector("pre")?.textContent ?? "";

    expect(promptText).toMatch(/психологии и здоровью/i);
    expect(promptText).toMatch(/не давай медицинских рекомендаций/i);
    expect(promptText).toMatch(/practices/i);
    expect(promptText).toMatch(/evidence/i);
  });

  it("для художественной литературы оставляет frameworks и practices пустыми по умолчанию, но допускает terms и questions", () => {
    const { container } = render(
      <BookInsightsPrompt
        bookTitle="Портрет Дориана Грея"
        bookAuthor="Оскар Уайльд"
        genre="Художественная литература"
        tags={[]}
        description=""
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ai-промпт/i }));
    const promptText = container.querySelector("pre")?.textContent ?? "";

    expect(promptText).toMatch(/художественная/i);
    expect(promptText).toMatch(/frameworks.*practices.*пуст/i);
    expect(promptText).toMatch(/questions.*можно заполнять/i);
    expect(promptText).toMatch(/terms.*только если/i);
    expect(promptText).toMatch(/evidence.*null/i);
    expect(promptText).not.toMatch(
      /верни пустые `terms`, `frameworks`, `practices`, `questions`/i,
    );
  });

  it("запрещает мета-дисклеймеры об источнике данных в заполняемых блоках", () => {
    const { container } = render(
      <BookInsightsPrompt
        bookTitle="Дюна"
        bookAuthor="Фрэнк Герберт"
        genre="Научная фантастика"
        tags={[]}
        description=""
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ai-промпт/i }));
    const promptText = container.querySelector("pre")?.textContent ?? "";

    expect(promptText).toMatch(/не пиши.*дисклеймер/i);
    expect(promptText).toMatch(/издательская аннотация не раскрывает/i);
    expect(promptText).toMatch(/проверить каждую деталь без полного анализа текста невозможно/i);
  });

  it("копирует промпт в буфер обмена", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <BookInsightsPrompt
        bookTitle="Дюна"
        bookAuthor="Фрэнк Герберт"
        genre="Научная фантастика"
        tags={[]}
        description=""
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /копировать/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain("Дюна");
  });
});
