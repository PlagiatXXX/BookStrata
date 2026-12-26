import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { draftFixture } from "../editorial/fixtures.test-utils";
import { EditorialImport } from "./EditorialImport";

const guide = { short_hook: "Знакомство с героиней", howToRead: "Читайте вслух", before: ["Совет"], likes: [], friction: [] };
const answer = JSON.stringify({ id: "10", guide, sources: [], alerts: [] });
const save = vi.fn();
function Host() {
  const [data, setData] = useState(() => ({ ...draftFixture().payload,
    guide: { short_hook: "Вступление" }, locks: ["guide.before"] } as ReturnType<typeof draftFixture>["payload"]));
  return <><EditorialImport active="guide" data={data} bookId={10} edit={next => {save(next); setData(next);}} savedVersion={2} />
    <p data-testid="guide">{data.guide?.howToRead}</p><p data-testid="status">{data.progress.guide}</p></>;
}
function start() {
  const user = userEvent.setup();
  render(<Host />);
  return user;
}
beforeEach(() => vi.clearAllMocks());

describe("Импорт в редактор", () => {
  it("сохраняет закреплённое имя при переносе независимого описания второго героя", async () => {
    const user = userEvent.setup();
    const edit = vi.fn();
    const base = { originalName: null, aliases: [], privateAliases: [], role: "main", description: "Герой", traits: [], relations: [], quote: null,
      sources: [{ title: "Текст", url: "https://example.org/book", scope: "Книга" }] };
    const characters = [{ ...base, key: "a", name: "Иван" }, { ...base, key: "b", name: "Лев" }];
    const data = { ...draftFixture().payload, characters, locks: ["characters[0].name"] };
    render(<EditorialImport active="characters" data={data} bookId={10} edit={edit} savedVersion={2} />);
    await user.click(screen.getByText("Вставить ответ"));
    const raw = JSON.stringify({ id: "10", alerts: [], characters: [
      { ...characters[0], name: "Ваня" }, { ...characters[1], description: "Сосед Ивана" },
    ] });
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: raw } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    expect(screen.getByLabelText("Заменить защищённое поле characters")).not.toBeChecked();
    await user.click(screen.getByText("Оставить закреплённые значения"));
    await user.click(screen.getByLabelText("Применить characters"));
    await user.click(screen.getByText("Применить выбранное (1)"));
    expect(edit.mock.calls[0][0].characters).toMatchObject([{ name: "Иван" }, { description: "Сосед Ивана" }]);
  });
  it("сохраняет выбор неизменившихся предложений после исправления другого поля", async () => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: answer } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    await user.click(screen.getByLabelText("Применить guide.howToRead"));
    await user.click(screen.getByLabelText("Применить guide.short_hook"));
    await user.click(screen.getByLabelText("Исправить guide.before"));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: '["Исправлено"]' } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(screen.getByLabelText("Применить guide.howToRead")).not.toBeChecked();
    expect(screen.getByLabelText("Применить guide.short_hook")).toBeChecked();
    expect(screen.getByLabelText("Заменить защищённое поле guide.before")).not.toBeChecked();
  });

  it("при повторной вставке целого ответа сравнивает и хранит новый исходник", async () => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    const area = screen.getByLabelText<HTMLTextAreaElement>("Ответ модели");
    for (const text of [answer, answer.replace("Совет", "Другое")]) {
      area.select();
      fireEvent.paste(area, { clipboardData: { getData: () => text } });
      expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    }
  });

  it("копирует актуальный запрос только по кнопке и оставляет отказ без JSON в работе", async () => {
    const user = start();
    const copy = vi.spyOn(navigator.clipboard, "writeText");
    await user.click(screen.getByRole("button", { name: "Скопировать запрос №2" }));
    expect(copy.mock.calls[0][0]).toContain("Каштанка");
    expect(copy.mock.calls[0][0]).not.toContain("Тётка");
    expect(screen.getByTestId("status")).toHaveTextContent("in_progress");
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: "Не удалось изучить материалы" } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    expect(screen.getByText(/Нет доступа к материалам\. Раздел остаётся/)).toBeVisible();
    expect(screen.queryByText(/Применить выбранное/)).toBeNull();
    expect(screen.getByTestId("status")).toHaveTextContent("in_progress");
  });

  it("показывает пять групп без изменения формы, переносит только выбранное и отменяет применение", async () => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: answer } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    for (const title of ["Новые данные", "Расхождения", "Защищённые поля", "Без изменений", "Не удалось определить"]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByText("Применить выбранное (1)"));
    expect(save.mock.calls[0][0].guide).toEqual({ short_hook: "Вступление", howToRead: "Читайте вслух" });
    await user.click(screen.getByText("Отменить применение"));
    expect(screen.getByTestId("guide")).toBeEmptyDOMElement();
    expect(screen.getByTestId("status")).toHaveTextContent("pending");
  });

  it("после вставки из буфера открывает сравнение, исправляет список и перепроверяет его, сохраняя оригинал", async () => {
    const user = start();
    const bad = answer.replace('["Совет"]', '["1","2","3","4"]');
    await navigator.clipboard.writeText(bad);
    await user.click(screen.getByRole("button", { name: /Вставить из буфера/ }));
    await user.click(await screen.findByRole("button", { name: "Исправить guide.before" }));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: '["Исправлено"]' } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(bad);
    await user.click(screen.getByRole("checkbox", { name: /Заменить защищённое поле guide.before/ }));
    await user.click(screen.getByText("Применить выбранное (2)"));
    expect(save.mock.calls[0][0].guide.before).toEqual(["Исправлено"]);
  });

  it("не предлагает чужой ответ к исправлению, отменяет сравнение без изменения данных", async () => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.change(screen.getByLabelText("Ответ модели"), { target: { value: answer.replace('"10"', '"11"') } });
    await user.click(screen.getByText("Сравнить с черновиком"));
    expect(screen.getByText(/Ответ относится к другой книге/)).toBeInTheDocument();
    expect(screen.queryByText("Скопировать запрос на исправление")).toBeNull();
    await user.click(screen.getByText("Отменить"));
    await waitFor(() => expect(screen.queryByLabelText("Ответ модели")).toBeNull());
    expect(save).not.toHaveBeenCalled();
  });
});
