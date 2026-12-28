// src/pages/AdminBooksPage/components/ContextChainEditor.test.tsx
// Редактор рубрики «За страницами книги»: источники факта, вид цитаты
// и лимиты «6 фактов + 1 цитата» (§1.1–1.3, §2.2).
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ContextChainEditor } from "./ContextChainEditor";
import type { ContextChainItem } from "@/lib/adminBooksApi";

function renderEditor(items: ContextChainItem[], error: string | null = null) {
  const onChange = vi.fn();
  const onErrorChange = vi.fn();
  const utils = render(
    <ContextChainEditor
      items={items}
      onChange={onChange}
      error={error}
      onErrorChange={onErrorChange}
    />,
  );
  return { ...utils, onChange, onErrorChange };
}

const fact = (title: string): ContextChainItem => ({
  icon: "history",
  title,
  text: "Текст",
});

describe("ContextChainEditor", () => {
  it("показывает подсказку про лимиты и название рубрики", () => {
    renderEditor([fact("Первый")]);

    expect(screen.getByText(/«За страницами книги»/)).toBeInTheDocument();
    expect(
      screen.getByText(/До 6 фактов и одна цитата/i),
    ).toBeInTheDocument();
  });

  it("добавляет источник с названием, ссылкой и страницей", () => {
    const { onChange } = renderEditor([fact("Первый")]);

    fireEvent.click(screen.getByRole("button", { name: /Источник/ }));
    expect(onChange).toHaveBeenCalled();
    const updater = onChange.mock.calls.at(-1)![0] as (
      prev: ContextChainItem[],
    ) => ContextChainItem[];
    expect(updater([fact("Первый")])[0].sources).toEqual([
      { title: "", url: "", place: "" },
    ]);
  });

  it("правит поля источника в существующем блоке", () => {
    const items: ContextChainItem[] = [
      {
        ...fact("Первый"),
        sources: [{ title: "Эксмо", url: "https://cdn.eksmo.ru/a.pdf" }],
      },
    ];
    const { onChange } = renderEditor(items);

    fireEvent.change(screen.getByLabelText("Источник 1: страница"), {
      target: { value: "с. 7" },
    });

    const updater = onChange.mock.calls.at(-1)![0] as (
      prev: ContextChainItem[],
    ) => ContextChainItem[];
    expect(updater(items)[0].sources).toEqual([
      { title: "Эксмо", url: "https://cdn.eksmo.ru/a.pdf", place: "с. 7" },
    ]);
  });

  it("удаляет источник", () => {
    const items: ContextChainItem[] = [
      {
        ...fact("Первый"),
        sources: [{ title: "Эксмо", url: "https://cdn.eksmo.ru/a.pdf" }],
      },
    ];
    const { onChange } = renderEditor(items);

    fireEvent.click(screen.getByRole("button", { name: "Удалить источник 1" }));

    const updater = onChange.mock.calls.at(-1)![0] as (
      prev: ContextChainItem[],
    ) => ContextChainItem[];
    expect(updater(items)[0].sources).toEqual([]);
  });

  it("не даёт добавить седьмой факт и подсказывает лимит", () => {
    const items = Array.from({ length: 6 }, (_, i) => fact(`Факт ${i + 1}`));
    const { onChange, onErrorChange } = renderEditor(items);

    fireEvent.click(screen.getByRole("button", { name: /Добавить факт/ }));

    expect(onChange).not.toHaveBeenCalled();
    expect(onErrorChange).toHaveBeenCalledWith(
      expect.stringMatching(/Не больше 6 фактов/),
    );
  });

  it("добавляет ровно одну цитату и блокирует вторую", () => {
    const { onChange, onErrorChange, rerender } = renderEditor([fact("Первый")]);

    fireEvent.click(screen.getByRole("button", { name: /Цитата/ }));
    const updater = onChange.mock.calls.at(-1)![0] as (
      prev: ContextChainItem[],
    ) => ContextChainItem[];
    const withQuote = updater([fact("Первый")]);
    expect(withQuote.at(-1)).toMatchObject({
      icon: "format_quote",
      quoteKind: "work",
    });

    rerender(
      <ContextChainEditor
        items={withQuote}
        onChange={onChange}
        onErrorChange={onErrorChange}
      />,
    );
    expect(screen.getByRole("button", { name: /Цитата/ })).toBeDisabled();
  });

  it("рекомендует первоисточник вместо Wikipedia", () => {
    renderEditor([
      {
        ...fact("Первый"),
        sources: [{ title: "Вики", url: "https://ru.wikipedia.org/wiki/X" }],
      },
    ]);

    expect(screen.getByText(/Wikipedia: .*первоисточник/)).toBeInTheDocument();
  });

  it("официальную ссылку не подсвечивает", () => {
    renderEditor([
      {
        ...fact("Первый"),
        sources: [{ title: "Эксмо", url: "https://cdn.eksmo.ru/a.pdf" }],
      },
    ]);

    expect(screen.queryByText(/официальную ссылку на первоисточник/)).toBeNull();
  });

  it("показывает ошибку клиентской проверки", () => {
    renderEditor([fact("Первый")], "Цитата может быть только одна");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Цитата может быть только одна",
    );
  });
});
