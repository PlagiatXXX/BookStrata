import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type EditorialPayload } from "@/lib/adminBooksApi";
import { issue, reportFor, reviewForm } from "../editorial/review.test-utils";
import { buildReviewSnapshot } from "../editorial/reviewSnapshot";
import { EditorialReview } from "./EditorialReview";

function setup(initial: EditorialPayload = reviewForm()) {
  const user = userEvent.setup();
  let latest = initial;
  function Editor() {
    const [data, setData] = useState(initial);
    return <EditorialReview bookId={10} savedVersion={3} data={data} edit={next => { latest = next; setData(next); }} />;
  }
  render(<Editor />);
  return { user, data: () => latest };
}

function pending() {
  const form = reviewForm();
  const snapshot = buildReviewSnapshot(10, form);
  return { form: { ...form, reviews: [{ snapshot }] }, snapshot };
}

function paste(raw: string) {
  fireEvent.change(screen.getByLabelText("Отчёт проверки"), { target: { value: raw } });
  fireEvent.click(screen.getByText("Разобрать отчёт"));
}

describe("Разбор отчёта №7", () => {
  it("не затирает правки во время чтения буфера, сравнивает с актуальной карточкой", async () => {
    const { form, snapshot } = pending();
    const user = userEvent.setup();
    const edit = vi.fn();
    let finish!: (text: string) => void;
    vi.spyOn(navigator.clipboard, "readText").mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const { rerender } = render(<EditorialReview bookId={10} data={form} edit={edit} savedVersion={2} />);
    await user.click(screen.getByRole("button", { name: /Вставить из буфера/ }));
    const changed = { ...form, guide: { ...form.guide, howToRead: "Поздняя правка" } };
    rerender(<EditorialReview bookId={10} data={changed} edit={edit} savedVersion={2} />);
    finish(reportFor(snapshot, [issue("guide.howToRead", "Вслух", "По главам")]));
    await waitFor(() => expect(edit).toHaveBeenCalled());
    expect(edit.mock.calls[0][0].guide.howToRead).toBe("Поздняя правка");
  });

  it("после отмены правки сохраняет последующее решение по другому замечанию", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("guide.before", ["Совет"], ["Введение"]), issue("guide.short_hook", "Вопрос", null, "unchecked")]));
    await user.click(screen.getByText("Принять исправление"));
    await user.click(screen.getByText("Отложить"));
    await user.click(screen.getByText("Отменить исправления"));
    expect(data().guide?.before).toEqual(["Совет"]);
    expect(data().reviews![0].decisions).toEqual([{ path: "guide.short_hook", action: "deferred" }]);
  });
  it("готовит исправление закреплённого номера вручную и переносит его только вместе с названием цикла", async () => {
    const { form, snapshot } = pending();
    form.locks = ["book.series.number"];
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("book.series.name", "Цикл", "Истории"), issue("book.series.number", 1, -1)]));
    const number = within(screen.getByRole("article", { name: "book.series.number" }));
    await user.click(number.getByText("Изменить вручную"));
    fireEvent.change(number.getByLabelText("Новое значение JSON"), { target: { value: "2" } });
    await user.click(number.getByText("Проверить и применить"));
    await user.click(number.getByText("Подтвердить замену"));
    expect(data().book.series).toMatchObject({ name: "Цикл", number: 1 });
    await user.click(screen.getByLabelText("Выбрать book.series.name"));
    await user.click(screen.getByText("Применить выбранное (2)"));
    expect(data().book.series).toMatchObject({ name: "Истории", number: 2 });
    expect(data().locks).toEqual(["book.series.number"]);
  });
  it("по команде копирует снимок в буфер и принимает только соответствующий ему отчёт", async () => {
    const { user, data } = setup();
    const copy = vi.spyOn(navigator.clipboard, "writeText");
    expect(copy).not.toHaveBeenCalled();
    await user.click(screen.getByText("Скопировать промпт проверки"));
    const snapshot = data().reviews![0].snapshot;
    expect(JSON.parse(copy.mock.calls[0][0].split("\nВход:\n")[1])).toEqual(snapshot);
    paste(reportFor({ id: "10", revision: "старый", focus: [] }));
    expect(screen.getByRole("alert")).toHaveTextContent(/версия снимка/i);
    expect(data().reviews![0].report).toBeUndefined();
    await navigator.clipboard.writeText(reportFor(snapshot));
    await user.click(screen.getByRole("button", { name: /Вставить из буфера/ }));
    await waitFor(() => expect(data().reviews![0].report).toBeTruthy());
    expect(screen.getByText(/Без замечаний: 6 из 6/)).toBeVisible();
    expect(data().progress.review).toBe("processed");
  });

  it("при недоступном буфере оставляет запрос для ручного копирования, не теряет исходный снимок", async () => {
    const { user, data } = setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("Запрещено"));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Промпт проверки").value).toContain(data().reviews![0].snapshot.revision);
    expect(screen.getByRole("alert")).toHaveTextContent(/вручную/);
  });

  it("показывает источник, исключает спорные и ошибочные замены из общего выбора, применяет и отменяет", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("book.edition.isbn", null, "123"), issue("guide.howToRead", "Вслух", "По главам"),
      issue("guide.short_hook", "Вопрос", "Спорное", "disputed"), issue("guide.before", ["Совет"], ["1", "2", "3", "4"], "suggestion")]));
    expect(screen.getByText("Обновился счётчик: 555")).toBeVisible();
    expect(data().book.ratings).toBeUndefined();
    expect(screen.getByText(/допустимо не более 3/i)).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    const row = screen.getByRole("article", { name: "guide.howToRead" });
    expect(within(row).getByText("Вслух")).toBeVisible();
    expect(within(row).getByText("По главам")).toBeVisible();
    await user.click(within(row).getByText("Обоснование и источники"));
    expect(within(row).getByRole("link", { name: "Текст" })).toHaveAttribute("href", "https://example.org/work");
    await user.click(screen.getByText("Выбрать подтверждённые исправления"));
    expect(screen.getByLabelText("Выбрать guide.howToRead")).toBeChecked();
    expect(screen.getByLabelText("Выбрать guide.short_hook")).not.toBeChecked();
    await user.click(screen.getByText("Применить выбранное (1)"));
    expect(data().guide?.howToRead).toBe("По главам");
    expect(data().reviews?.[0].decisions).toEqual([{ path: "guide.howToRead", action: "accepted" }]);
    await user.click(screen.getByText("Отменить исправления"));
    expect(data().guide?.howToRead).toBe("Вслух");
    expect(data().reviews?.[0].decisions).toEqual([]);
  });

  it("исправляет недопустимый список, отклоняет с причиной и формирует точечный запрос", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("guide.before", ["Совет"], ["1", "2", "3", "4"]), issue("guide.short_hook", "Вопрос", null, "unchecked")]));
    const row = within(screen.getByRole("article", { name: "guide.before" }));
    await user.click(row.getByText("Изменить вручную"));
    fireEvent.change(row.getByLabelText("Новое значение JSON"), { target: { value: '["Введение"]' } });
    await user.click(row.getByText("Проверить и применить"));
    expect(data().guide?.before).toEqual(["Введение"]);
    const other = within(screen.getByRole("article", { name: "guide.short_hook" }));
    await user.click(other.getByText("Отклонить"));
    fireEvent.change(other.getByLabelText("Причина отклонения"), { target: { value: "Сверено" } });
    await user.click(other.getByText("Подтвердить отклонение"));
    expect(data().reviews![0].decisions?.[1]).toMatchObject({ action: "rejected", comment: "Сверено" });
    await user.click(other.getByText("Перепроверить"));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(data().reviews?.[1].snapshot.focus).toEqual(["guide.short_hook"]);
    expect(data().reviews?.[0].report).toBeTruthy();
  });
});
