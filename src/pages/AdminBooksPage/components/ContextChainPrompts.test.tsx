import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { ContextChainItem } from "@/lib/adminBooksApi";
import { ContextChainPrompts } from "./ContextChainPrompts";

const clipboardMock = vi.fn();
Object.defineProperty(navigator, "clipboard", {
  value: { writeText: clipboardMock },
  configurable: true,
  writable: true,
});

const existing: ContextChainItem[] = [
  {
    icon: "history_edu",
    title: "Название придумала Зельда",
    text: "Фицджеральд долго работал с рабочим названием.",
  },
];

/** Ответ модели на шаге 1 */
const factsJson = JSON.stringify([
  {
    icon: "history_edu",
    title: "Название придумала Зельда",
    text: "Итоговый вариант заглавия во многом обязан Зельде.",
    sources: [{ title: "Письма Перкинсу", url: "https://example.com/letters" }],
  },
  {
    icon: "format_quote",
    title: "Слова автора о книге",
    text: "«Я хотел написать что-то новое».",
    quoteKind: "author_words",
  },
]);

/** Отчёт фактчекера */
const reportJson = JSON.stringify({ summary: "одна ошибка", issues: [] });

function renderUi(overrides: Partial<Parameters<typeof ContextChainPrompts>[0]> = {}) {
  const onApply = vi.fn();
  const onError = vi.fn();
  render(
    <ContextChainPrompts
      bookTitle="Великий Гэтсби"
      bookAuthor="Фрэнсис Скотт Фицджеральд"
      genre="Классика"
      tags={["XX век"]}
      description="История о мечте."
      items={existing}
      onApply={onApply}
      onError={onError}
      {...overrides}
    />,
  );
  return { onApply, onError };
}

const expand = () =>
  fireEvent.click(
    screen.getByRole("button", { name: /Промпты рубрики: факты → фактчек → ревью/i }),
  );

describe("ContextChainPrompts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clipboardMock.mockResolvedValue(undefined);
  });

  it("свёрнут по умолчанию, шаги появляются после раскрытия", () => {
    renderUi();
    expect(screen.queryByText("1. Факты со источниками")).toBeNull();

    expand();
    expect(screen.getByText("1. Факты со источниками")).toBeDefined();
    expect(screen.getByText("2. Проверка фактов (фактчекер)")).toBeDefined();
    expect(screen.getByText("3. Итоговое ревью")).toBeDefined();
  });

  it("копирует промпт фактов и показывает его текст", () => {
    renderUi();
    expand();
    fireEvent.click(screen.getAllByRole("button", { name: /Показать промпт/i })[0]);

    expect(screen.getByText(/Собери рубрику «За страницами книги»/)).toBeDefined();

    fireEvent.click(screen.getAllByRole("button", { name: /Копировать промпт/i })[0]);
    expect(clipboardMock).toHaveBeenCalledWith(
      expect.stringContaining("«Великий Гэтсби» — Фрэнсис Скотт Фицджеральд"),
    );
    return waitFor(() => expect(screen.getByText("Скопировано")).toBeDefined());
  });

  it("промпт фактчека недоступен, пока в рубрике пусто", () => {
    renderUi({ items: [] });
    expand();

    expect(
      screen.getAllByRole("button", { name: /Копировать промпт/i })[1],
    ).toBeDisabled();
    expect(screen.getByText(/проверять пока нечего/i)).toBeDefined();
  });

  it("промпт фактчека доступен после вставки фактов и содержит их", () => {
    renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("JSON фактов от модели"), {
      target: { value: factsJson },
    });

    fireEvent.click(screen.getAllByRole("button", { name: /Копировать промпт/i })[1]);
    expect(clipboardMock).toHaveBeenCalledWith(
      expect.stringContaining("Проверяемый JSON рубрики"),
    );
    expect(clipboardMock).toHaveBeenLastCalledWith(
      expect.stringContaining("https://example.com/letters"),
    );
  });

  it("промпт ревью требует отчёт фактчекера", () => {
    renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("JSON фактов от модели"), {
      target: { value: factsJson },
    });

    expect(
      screen.getAllByRole("button", { name: /Копировать промпт/i })[2],
    ).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Отчёт фактчекера (JSON)"), {
      target: { value: reportJson },
    });
    fireEvent.click(screen.getAllByRole("button", { name: /Копировать промпт/i })[2]);
    expect(clipboardMock).toHaveBeenLastCalledWith(
      expect.stringContaining("одна ошибка"),
    );
  });

  it("применяет JSON фактов к рубрике", () => {
    const { onApply, onError } = renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("JSON фактов от модели"), {
      target: { value: factsJson },
    });
    fireEvent.click(screen.getByRole("button", { name: /Применить к рубрике/i }));

    expect(onError).toHaveBeenCalledWith(null);
    const applied = onApply.mock.calls[0][0] as ContextChainItem[];
    expect(applied).toHaveLength(2);
    expect(applied[1].quoteKind).toBe("author_words");
  });

  it("показывает ошибку на битом JSON и не трогает рубрику", () => {
    const { onApply, onError } = renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("JSON фактов от модели"), {
      target: { value: "не json" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Применить к рубрике/i }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("JSON"),
    );
    expect(onError).toHaveBeenCalledWith(expect.stringContaining("JSON"));
  });

  it("переносит источник из Wikipedia в редактор", () => {
    const { onApply, onError } = renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("JSON фактов от модели"), {
      target: {
        value: JSON.stringify([
          {
            icon: "movie",
            title: "Фильм",
            text: "…",
            sources: [{ title: "Вики", url: "https://ru.wikipedia.org/wiki/Гэтсби" }],
          },
        ]),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Применить к рубрике/i }));

    expect(onApply.mock.calls[0]?.[0]).toMatchObject([{ sources: [{ title: 'Вики' }] }]);
    expect(onError).toHaveBeenCalledWith(null);
  });

  it("подставляет текущую рубрику в поле JSON", () => {
    renderUi();
    expand();
    fireEvent.click(screen.getByRole("button", { name: /Взять текущую рубрику/i }));

    const textarea = screen.getByLabelText("JSON фактов от модели") as HTMLTextAreaElement;
    expect(textarea.value).toContain("Название придумала Зельда");
  });

  it("применяет итоговые факты после ревью", () => {
    const { onApply } = renderUi();
    expand();
    fireEvent.change(screen.getByLabelText("Итоговый JSON после ревью"), {
      target: {
        value: JSON.stringify({ conclusion: "ready", facts: existing }),
      },
    });

    expect(screen.getByText(/заключение: готово к утверждению/i)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Применить итоговые факты/i }));
    const applied = onApply.mock.calls[0][0] as ContextChainItem[];
    expect(applied).toHaveLength(1);
  });
});
