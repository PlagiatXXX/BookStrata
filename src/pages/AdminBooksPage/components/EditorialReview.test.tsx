import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type EditorialPayload } from "@/lib/adminBooksApi";
import { fact, factReport, issue, reportFor, reviewForm } from "../editorial/review.test-utils";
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

function characterForm() {
  const form = reviewForm();
  form.characters = [
    { key: "c1", name: "Эрика Фэйн", role: "main", description: "Рассказчица.", relations: [{ to: "c7", label: "подруга" }] },
    { key: "c7", name: "Ноа", role: "supporting", description: "Школьница.", relations: [{ to: "c1", label: "лучшая подруга" }] },
  ];
  return form;
}

function withCharacters() {
  const form = characterForm();
  const snapshot = buildReviewSnapshot(10, form);
  const editor = setup({ ...form, reviews: [{ snapshot }] });
  paste(reportFor(snapshot, [issue("characters[0].name", "Эрика Фэйн", null),
    issue("characters[0].relations[0].label", "подруга", null), issue("characters[1].description", "Школьница.", null),
    issue("characters[1].relations[0].label", "лучшая подруга", null)]));
  return editor;
}

describe("Разбор отчёта №7", () => {
  it('после смены автора поясняет, что повторная проверка не обязательна для публикации', () => {
    const data = reviewForm();
    const snapshot = buildReviewSnapshot(10, data);
    data.book.authors = ['Другой автор'];
    setup({ ...data, reviews: [{ snapshot, report: JSON.parse(reportFor(snapshot)) }] });
    expect(screen.getByText(/Изменилось произведение или автор/)).toHaveTextContent(/можно опубликовать без повторной проверки/i);
  });

  it('копирует всю карточку с ручной оценкой ДНК и семью героями без источников, принимает отчёт без потери данных', async () => {
    const form = reviewForm();
    form.dna = { emotionalWeight: { value: 60, reason: 'Оценка редактора' } };
    form.characters = Array.from({ length: 7 }, (_, i) => ({
      key: `c${i + 1}`, name: `Герой ${i + 1}`, role: 'supporting', description: 'Персонаж повести.', sources: [],
    }));
    const original = structuredClone(form);
    const { user, data } = setup(form);
    await user.click(screen.getByRole('button', { name: 'Скопировать промпт проверки' }));
    expect(screen.queryByRole('alert')).toBeNull();
    const text = await navigator.clipboard.readText();
    const snapshot = JSON.parse(text.trim().split('\n').at(-1)!);
    expect(snapshot).toEqual(data().reviews?.at(-1)?.snapshot);
    expect(snapshot.focus).toEqual([]);
    expect(snapshot.card[2].dna.emotionalWeight).toEqual({
      value: 60, reason: 'Оценка редактора', level: 'insufficient', sources: [],
    });
    expect(snapshot.card[5].characters).toHaveLength(7);
    paste(reportFor(snapshot, [issue('dna.emotionalWeight.value', 60, 55)]));
    expect(data().reviews?.at(-1)?.report).toBeDefined();
    expect(data().dna).toEqual(original.dna);
    expect(data().characters).toEqual(original.characters);
  });

  it("копирует проверку старой карточки без подмены ролей и принимает отчёт по исходным данным", async () => {
    const form = characterForm();
    const characters = ["protagonist", "protagonist", "antagonist", "antagonist", "minor"].map((role, i) => ({
      characterId: 75 + i, key: String(75 + i), name: ["Кейд", "Стейси", "Крис", "Бернадетт", "Бейс"][i],
      description: "Герой книги.", role,
    }));
    const { user, data } = setup({ ...form, characters });
    await user.click(screen.getByText("Скопировать промпт проверки"));
    const snapshot = data().reviews?.at(-1)?.snapshot;
    expect(snapshot?.card[5].characters).toMatchObject([
      { role: "protagonist" }, { role: "protagonist" }, { role: "antagonist" }, { role: "antagonist" }, { role: "minor" },
    ]);
    paste(reportFor(snapshot!, [issue("characters[2].role", "antagonist", "main")]));
    expect(data().reviews?.at(-1)?.report).toBeDefined();
    expect(data().characters).toEqual(characters);
  });

  it("при неизвестной роли называет героя и предлагает исправить раздел вместо вывода пути JSON", async () => {
    const form = characterForm();
    form.characters![0].role = "mystery";
    const { user, data } = setup(form);
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Эрика Фэйн.*роль.*Персонажи/i);
    expect(screen.getByRole("alert")).not.toHaveTextContent("characters[0].role");
    expect(data().reviews?.length ?? 0).toBe(0);
  });

  it("оставляет обе прежние связи в группе после точечной перепроверки описания Ноа", async () => {
    const { user, data } = withCharacters();
    const description = within(screen.getByRole("article", { name: "Ноа · Описание" }));
    await user.click(description.getByText("Перепроверить"));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    const next = data().reviews!.at(-1)!.snapshot;
    const path = "characters[1].description";
    expect(next.focus).toEqual([path]);
    paste(reportFor(next, [issue(path, "Школьница.", null, "unconfirmed")]));
    expect(screen.queryByRole("alert")).toBeNull();
    const group = within(screen.getByRole("group", { name: "Ноа · 3 связанных замечания" }));
    expect(group.getAllByRole("article")).toHaveLength(3);
    await user.click(within(group.getByRole("article", { name: "Ноа · Описание" })).getByText("Отложить"));
    expect(data().reviews?.[1].decisions).toEqual([{ path, action: "deferred" }]);
    expect(data().reviews?.[0].decisions).toEqual([]);
  });

  it("не объединяет персонажей с повторно использованным ключом, но другим именем", () => {
    const form = characterForm();
    const snapshot = buildReviewSnapshot(10, form);
    const report = JSON.parse(reportFor(snapshot, [issue("characters[0].relations[0].label", "подруга", null),
      issue("characters[1].relations[0].label", "лучшая подруга", null)]));
    const current = { ...form, characters: [form.characters![0], { ...form.characters![1], name: "Мария" }] };
    const path = "characters[1].description";
    const next = buildReviewSnapshot(10, current, [path]);
    setup({ ...current, reviews: [{ snapshot, report }, { snapshot: next }] });
    paste(reportFor(next, [issue(path, "Школьница.", null)]));
    const group = within(screen.getByRole("group", { name: "Эрика Фэйн ↔ Ноа · 2 связанных замечания" }));
    expect(group.queryByRole("article", { name: "Мария · Описание" })).toBeNull();
    expect(screen.getByRole("article", { name: "Мария · Описание" })).toBeVisible();
  });

  it("сохраняет имена из проверенного снимка, а перепроверку подписывает по текущему черновику", async () => {
    const form = characterForm();
    const snapshot = buildReviewSnapshot(10, form);
    const report = JSON.parse(reportFor(snapshot, [issue("characters[0].name", "Эрика Фэйн", null)]));
    report.review[5].checked = ["characters[0].name", "characters[0].description"];
    const swapped = { ...form, characters: [...form.characters!].reverse() };
    const next = buildReviewSnapshot(10, swapped, ["guide.howToRead"]);
    const current = { ...swapped, characters: [{ ...swapped.characters[0], name: "Нора" }, swapped.characters[1]] };
    const { user } = setup({ ...current, reviews: [{ snapshot, report }, { snapshot: next }] });
    paste(reportFor(next));
    const article = screen.getByRole("article", { name: "Эрика Фэйн · Имя" });
    const checked = within(article.closest("details")!).getByText("Проверенные поля · 2");
    await user.click(checked);
    expect(within(checked.closest("details")!).getByText("Эрика Фэйн")).toBeVisible();
    await user.click(within(article).getByText("Перепроверить"));
    expect(screen.getByRole("checkbox", { name: /^Нора · Имя/ })).toBeChecked();
  });

  it("после точечной перепроверки одного поля факта разделяет оставшиеся отложенные и новые замечания", async () => {
    const form = { ...reviewForm(), contextChain: [fact(1)] };
    const snapshot = buildReviewSnapshot(10, form);
    const title = issue("contextChain[0].title", "История 1", null, "suggestion");
    const text = issue("contextChain[0].text", "Текст 1", null);
    const report = JSON.parse(factReport(snapshot, [], [{ ...title, problem: "Сверить заголовок" }, text]));
    const decisions = [title, text].map(({ path }) => ({ path, action: "deferred" as const }));
    const next = buildReviewSnapshot(10, form, [text.path]);
    const { user, data } = setup({ ...form, reviews: [{ snapshot, report, decisions }, { snapshot: next }] });
    paste(factReport(next, [], [{ ...text, problem: "Исправить дату в тексте" }]));
    expect(screen.getByText("Рассмотрено 0 из 2")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Отложенные" }));
    const history = within(screen.getByRole("article", { name: "История 1" }));
    expect(history.getByText("Сверить заголовок")).toBeVisible();
    expect(history.queryByText("Исправить дату в тексте")).toBeNull();
    expect(history.getByText("Отложено")).toBeVisible();
    expect(history.queryByText("Отложить")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Нерассмотренные" }));
    expect(history.getByText("Исправить дату в тексте")).toBeVisible();
    expect(history.queryByText("Сверить заголовок")).toBeNull();
    await user.click(history.getByText("Отложить"));
    expect(data().reviews?.[1].decisions).toEqual([{ path: text.path, action: "deferred" }]);
    expect(data().reviews?.[0].decisions).toEqual(decisions);
  });

  it("закрывает форму отклонения при массовом принятии и не восстанавливает её после отмены", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("guide.howToRead", "Вслух", "По главам")]));
    await user.click(screen.getByLabelText("Выбрать Как читать"));
    await user.click(screen.getByText("Отклонить"));
    fireEvent.change(screen.getByLabelText("Причина отклонения"), { target: { value: "Решение изменилось" } });
    await user.click(screen.getByText("Применить выбранное (1)"));
    await user.click(screen.getByText(/· Принято/));
    expect(screen.queryByRole("button", { name: "Подтвердить отклонение" })).toBeNull();
    expect(screen.getByRole("button", { name: "Перепроверить" })).toBeVisible();
    expect(data().reviews?.[0].decisions).toEqual([{ path: "guide.howToRead", action: "accepted" }]);
    await user.click(screen.getByText("Отменить исправления"));
    expect(screen.queryByLabelText("Причина отклонения")).toBeNull();
    expect(screen.getByText("Принять исправление")).toBeVisible();
  });

  it("объединяет описание Ноа с обеими связями, но оставляет решения по полям независимыми", async () => {
    const { user, data } = withCharacters();
    const group = within(screen.getByRole("group", { name: "Ноа · 3 связанных замечания" }));
    expect(group.getAllByRole("article").map(row => row.getAttribute("aria-label"))).toEqual([
      "Эрика Фэйн → Ноа · Связь", "Ноа · Описание", "Ноа → Эрика Фэйн · Связь",
    ]);
    const description = within(group.getByRole("article", { name: "Ноа · Описание" }));
    await user.click(description.getByText("Оставить текущее"));
    expect(description.getByText("Школьница.")).not.toBeVisible();
    expect(description.getByText(/Оставлено текущее значение/)).toBeVisible();
    await user.click(description.getByText(/Оставлено текущее значение/));
    expect(description.getByText("Школьница.")).toBeVisible();
    expect(group.getAllByRole("button", { name: "Отложить" })).toHaveLength(2);
    expect(data().reviews?.[0].decisions).toEqual([{ path: "characters[1].description", action: "confirmed" }]);
  });

  it("фильтрует решения без потери ручного ввода и не засчитывает отложенное в прогресс", async () => {
    const { form, snapshot } = pending();
    const { user } = setup(form);
    paste(reportFor(snapshot, [issue("guide.before", ["Совет"], null), issue("guide.short_hook", "Вопрос", null),
      issue("guide.howToRead", "Вслух", "По главам")]));
    expect(screen.getByText("Рассмотрено 0 из 3")).toBeVisible();
    const progress = screen.getByRole("progressbar", { name: "Рассмотрено замечаний" });
    expect(progress).toHaveAttribute("max", "3");
    await user.click(within(screen.getByRole("article", { name: "Что знать до чтения" })).getByText("Отложить"));
    await user.click(within(screen.getByRole("article", { name: "Вводная фраза" })).getByText("Оставить текущее"));
    await user.click(within(screen.getByRole("article", { name: "Как читать" })).getByText("Изменить вручную"));
    fireEvent.change(screen.getByLabelText("Новое значение"), { target: { value: "Не потерять" } });
    for (const [filter, label] of [["Отложенные", "Что знать до чтения"], ["Рассмотренные", "Вводная фраза"], ["Нерассмотренные", "Как читать"]]) {
      const button = screen.getByRole("button", { name: filter });
      await user.click(button);
      expect(button).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByRole("article")).toHaveLength(1);
      expect(screen.getByRole("article", { name: label })).toBeVisible();
      expect(screen.getByText("Рассмотрено 1 из 3")).toBeVisible();
      expect(progress).toHaveAttribute("value", "1");
    }
    expect(screen.getByLabelText("Новое значение")).toHaveValue("Не потерять");
    await user.click(screen.getByRole("button", { name: "Все" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("не применяет выбранные замены, скрытые фильтром, и сбрасывает фильтр при новом отчёте", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("guide.howToRead", "Вслух", "По главам")]));
    await user.click(screen.getByLabelText("Выбрать Как читать"));
    await user.click(screen.getByRole("button", { name: "Отложенные" }));
    expect(screen.getByText(/Нет замечаний по этому фильтру/)).toBeVisible();
    expect(screen.getByText("Применить выбранное (1)")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Выбрать подтверждённые исправления" })).toBeNull();
    await user.click(screen.getByText("Скопировать промпт проверки"));
    paste(reportFor(data().reviews!.at(-1)!.snapshot, [issue("guide.short_hook", "Вопрос", null)]));
    expect(screen.getByRole("button", { name: "Все" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("article", { name: "Вводная фраза" })).toBeVisible();
    expect(data().guide?.howToRead).toBe("Вслух");
  });

  it("учитывает принятое исправление факта в прогрессе, фильтрует отложенное и пересчитывает после отмены", async () => {
    const form = { ...reviewForm(), contextChain: [fact(1), fact(2)] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    const corrected = { ...fact(1), text: "Исправленный текст", sources: [{ title: "Архив", url: "https://example.org/work" }] };
    paste(factReport(snapshot, [], [issue("contextChain[0]", fact(1), corrected), issue("contextChain[1]", fact(2), null, "unconfirmed")]));
    await user.click(within(screen.getByRole("article", { name: "История 2" })).getByText("Отложить"));
    await user.click(screen.getByText("Принять исправление"));
    expect(screen.getByText("Рассмотрено 1 из 2")).toBeVisible();
    expect(screen.getByText("Подтверждено фактов: 1 из 2")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Отложенные" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "История 2" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Рассмотренные" }));
    expect(screen.getByRole("article", { name: "История 1" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Исключить факт" })).toBeNull();
    await user.click(screen.getByText("Отменить исправления"));
    expect(screen.getByText("Рассмотрено 0 из 2")).toBeVisible();
    expect(data().contextChain).toEqual(form.contextChain);
  });

  it("объясняет, как исправить источник ограничений в РФ из отчёта, не блокируя другие предложения", async () => {
    const form = reviewForm();
    const source = { title: "Федеральный список экстремистских материалов", url: "https://minjust.gov.ru/ru/extremist-materials/" };
    form.sources = [{ ...form.sources![0], ...source, id: "minjust", fields: ["book.service.restrictionsRU"] }];
    const current = { status: "unverified", note: "Проверка не внесена", refs: [] };
    const proposed = { status: "unverified", note: "Иные основания не проверены.", refs: [source] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(reportFor(snapshot, [issue("book.service.restrictionsRU", current, proposed, "suggestion"),
      issue("book.edition.isbn", null, "9781638935469", "suggestion")]));

    const article = screen.getByRole("article", { name: "Ограничения в РФ" });
    const row = within(article);
    expect(article).toHaveTextContent(/коды изученных источников из паспорта/i);
    expect(article).not.toHaveTextContent(/refs\[0\]|нужна строка/);
    expect(row.queryByText("Принять исправление")).toBeNull();
    expect(screen.getByRole("button", { name: "Принять исправление" })).toBeVisible();
    expect(data().book.service).toBeUndefined();

    await user.click(row.getByText("Изменить вручную"));
    const input = row.getByLabelText("Новое значение JSON");
    fireEvent.change(input, { target: { value: JSON.stringify({ ...proposed, refs: [source.url] }) } });
    await user.click(row.getByText("Проверить и применить"));
    expect(row.getByRole("alert")).toHaveTextContent(/коды изученных источников из паспорта/i);
    expect(data().book.service).toBeUndefined();

    const corrected = { ...proposed, refs: ["minjust"] };
    fireEvent.change(input, { target: { value: JSON.stringify(corrected) } });
    await user.click(row.getByText("Проверить и применить"));
    expect(data().book.service?.restrictionsRU).toEqual(corrected);
  });

  it("не подставляет ошибочный unverified и при ручном выборе сохраняет только код репрезентации", async () => {
    const form = reviewForm();
    form.book.service = { representation: { status: "confirmed", note: "Не подтверждено текстом", refs: ["s1"] } };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    const path = "book.service.representation.status";
    paste(reportFor(snapshot, [issue(path, "confirmed", "unverified"), issue("book.service.restrictionsRU.status", "unverified", null)]));
    const row = within(screen.getByRole("article", { name: "Статус репрезентации" }));
    expect(row.queryByText("Принять исправление")).toBeNull();
    expect(row.getByText("Не проверено")).toBeVisible();
    await user.click(row.getByText("Изменить вручную"));
    const select = row.getByRole("combobox", { name: "Новое значение" });
    expect(select).toHaveValue("");
    expect(row.getByText("Проверить и применить")).toBeDisabled();
    expect(row.getAllByRole("option").filter(option => !option.hasAttribute("disabled")).map(option => option.textContent))
      .toEqual(["Не установлено", "Подтверждено", "Отсутствует"]);
    const legal = within(screen.getByRole("article", { name: "Статус ограничений в РФ" }));
    await user.click(legal.getByText("Изменить вручную"));
    expect(legal.getByRole("combobox")).toHaveValue("unverified");
    expect(legal.getAllByRole("option").map(option => option.getAttribute("value"))).toEqual(["unverified", "not_found", "possible", "confirmed"]);
    await user.selectOptions(select, "unknown");
    await user.click(row.getByText("Проверить и применить"));
    expect(data().book.service).toEqual({ representation: { status: "unknown", note: "Не подтверждено текстом", refs: ["s1"] } });
    expect(data().reviews?.[0].decisions).toEqual([{ path, action: "edited", applied: 'unknown' }]);
  });

  it("принимает текст с кавычками и переносами как строку без JSON", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("guide.howToRead", "Вслух", "По главам")]));
    await user.click(screen.getByText("Изменить вручную"));
    const field = screen.getByRole("textbox", { name: "Новое значение" });
    expect(field).toHaveValue("По главам");
    const value = 'Начните с "Введения".\nЗатем по главам.';
    fireEvent.change(field, { target: { value } });
    await user.click(screen.getByText("Проверить и применить"));
    expect(data().guide?.howToRead).toBe(value);
  });

  it("для пока неизвестного года не превращает пустой ввод в ноль, проверяет число по схеме", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste(reportFor(snapshot, [issue("book.edition.year", null, null, "unchecked")]));
    await user.click(screen.getByText("Изменить вручную"));
    const input = screen.getByRole("spinbutton", { name: "Новое значение" });
    expect(input).toHaveValue(null);
    const submit = screen.getByText("Проверить и применить");
    expect(submit).toBeDisabled();
    fireEvent.change(input, { target: { value: "10000" } });
    await user.click(submit);
    expect(screen.getByRole("alert")).toBeVisible();
    expect(data().book.edition?.year).toBeUndefined();
    fireEvent.change(input, { target: { value: "2015" } });
    await user.click(submit);
    expect(data().book.edition?.year).toBe(2015);
  });

  it("не путает отсутствующий объект цикла со строкой и сообщает об ошибках JSON", async () => {
    const form = reviewForm();
    form.book.series = null;
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(reportFor(snapshot, [issue("book.series", null, null, "unchecked")]));
    await user.click(screen.getByText("Изменить вручную"));
    const field = screen.getByLabelText("Новое значение JSON");
    fireEvent.change(field, { target: { value: "{" } });
    await user.click(screen.getByText("Проверить и применить"));
    expect(screen.getByRole("alert")).toHaveTextContent(/синтаксис JSON/);
    expect(data().book.series).toBeNull();
  });

  it("показывает направление связи по ключу, а в перепроверку передаёт исходный путь", async () => {
    const { user, data } = withCharacters();
    expect(screen.queryByRole("alert")).toBeNull();
    const row = within(screen.getByRole("article", { name: "Эрика Фэйн → Ноа · Связь" }));
    expect(screen.getByRole("article", { name: "Ноа → Эрика Фэйн · Связь" })).toBeVisible();
    await user.click(row.getByText("Перепроверить"));
    expect(screen.getByRole("checkbox", { name: "Эрика Фэйн → Ноа · Связь" })).toBeChecked();
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(data().reviews?.at(-1)?.snapshot.focus).toEqual(["characters[0].relations[0].label"]);
  });

  it("сворачивает справку и охват, оставляя предупреждение и группируя поля по терминам", async () => {
    const form = reviewForm();
    form.insights = { terms: [{ term: "Ночь дьявола", definition: "Канун праздника" }] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user } = setup({ ...form, reviews: [{ snapshot }] });
    const report = JSON.parse(reportFor(snapshot, [issue("insights.terms[0].definition", "Канун праздника", "Накануне праздника")]));
    report.alerts = ["Важно: Сверьте перевод.", "Справка: Проверить ещё одну площадку не удалось."];
    report.review[4].checked = ["insights.terms[0].term", "insights.terms[0].definition", "insights.questions"];
    paste(JSON.stringify(report));
    expect(screen.getByRole("note")).toHaveTextContent("Сверьте перевод.");
    expect(screen.getByText(report.alerts[1])).not.toBeVisible();
    await user.click(screen.getByText("Общие замечания и результаты проверки · 2"));
    expect(screen.getByText(report.alerts[1])).toBeVisible();
    const fields = screen.getByText("Проверенные поля · 3");
    expect(fields.closest("details")).not.toHaveAttribute("open");
    await user.click(fields);
    const list = within(fields.closest("details")!);
    expect(list.getByText("Ночь дьявола")).toBeVisible();
    expect(list.getByText("Термин, Определение")).toBeVisible();
    expect(list.getByText("Вопросы для обсуждения")).toBeVisible();
    const row = within(screen.getByRole("article", { name: "Ночь дьявола · Определение" }));
    expect(row.getByText("insights.terms[0].definition")).not.toBeVisible();
    await user.click(row.getByText("Обоснование и источники"));
    expect(row.getByText("insights.terms[0].definition")).toBeVisible();
  });

  it("называет площадку из снимка без старых агрегатов и переводит значения ДНК и вложенных полей", async () => {
    const form = reviewForm();
    const rating = { site: "ЛитРес", score: 4, scale: 5, count: 123, method: "visible", date: "2026-10-10", ref: "s1" };
    form.book.ratings = [{ site: "MyBook", score: 5 }, rating];
    form.dna = { complexity: { value: 31, level: "medium", reason: "По фрагменту", sources: [
      { type: "Фрагмент", title: "Книга", url: "https://example.org/work", date: "2026-12-01", scope: "Первая глава" },
    ] } };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(reportFor(snapshot, [issue("book.ratings[0]", rating, null, "unchecked"), issue("dna.complexity.level", "medium", "preliminary")]));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(within(screen.getByRole("article", { name: "Рейтинг · ЛитРес" })).getByText("На странице")).toBeVisible();
    const level = within(screen.getByRole("article", { name: "Сложность · Достоверность оценки" }));
    expect(level.getByText("Средняя")).toBeVisible();
    expect(level.getByText("Предварительная")).toBeVisible();
    await user.click(level.getByText("Изменить вручную"));
    expect(level.getByRole("combobox")).toHaveValue("preliminary");
    await user.click(level.getByText("Проверить и применить"));
    expect(data().dna?.complexity).toMatchObject({ value: 31, level: "preliminary" });
  });

  it("записывает логическое значение выбора, а не строку false", async () => {
    const form = reviewForm();
    form.insights = { frameworks: [{ name: "Модель", editorialName: true, ordered: true, essence: "Описание модели", steps: ["Начало", "Конец"], useCase: "Пример" }] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(reportFor(snapshot, [issue("insights.frameworks[0].ordered", true, false)]));
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByText("Изменить вручную"));
    expect(screen.getByRole("combobox")).toHaveDisplayValue("Нет");
    await user.click(screen.getByText("Проверить и применить"));
    expect(data().insights?.frameworks?.[0].ordered).toBe(false);
  });

  it("оставляет title в оригинале ответа и сохраняет term в проверенных полях", () => {
    const form = reviewForm();
    form.insights = { terms: [{ term: "Всадники", definition: "Школьное прозвище друзей." }] };
    const snapshot = buildReviewSnapshot(10, form, ["insights.terms[0].term"]);
    const { data } = setup({ ...form, reviews: [{ snapshot }] });
    const raw = reportFor({ ...snapshot, focus: ["insights.terms[0].title"] });
    paste(raw);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    expect(data().reviews![0].report).toEqual(JSON.parse(reportFor(snapshot)));
  });

  it("сохраняет ошибочный оригинал при ручном исправлении запятой", () => {
    const { form, snapshot } = pending();
    const { data } = setup(form);
    const report = reportFor(snapshot);
    const original = report.replace(',', '');
    paste(original);
    expect(screen.getByRole("alert")).toHaveTextContent(/запятая/);
    paste(report);
    expect(data().reviews![0].report).toEqual(JSON.parse(report));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(original);
  });

  it("показывает ошибку в исходном тексте, а после новой вставки оставляет оригинал только у своего отчёта", async () => {
    const { form, snapshot } = pending();
    const { user, data } = setup(form);
    paste('Ответ:\n{"review": [');
    expect(screen.getByRole("alert")).toHaveTextContent(/Не закрыт массив.*review/);
    expect(data().reviews![0].report).toBeUndefined();
    const text = `Результат:\n${reportFor(snapshot)}\nПроверка завершена.`;
    const area = screen.getByLabelText<HTMLTextAreaElement>("Отчёт проверки");
    await user.click(area);
    area.select();
    await user.paste(text);
    expect(area).toHaveValue(text);
    await user.click(screen.getByText("Разобрать отчёт"));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    expect(data().reviews![0].report).toEqual(JSON.parse(reportFor(snapshot)));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(screen.queryByLabelText("Исходный ответ")).toBeNull();
    expect(screen.getByLabelText("Отчёт проверки")).toHaveValue("");
  });

  it("показывает главное замечание и откладывает все проблемы одной истории, не затрагивая другую", async () => {
    const form = { ...reviewForm(), contextChain: [fact(1), fact(2)] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(factReport(snapshot, [], [issue("contextChain[0].title", "История 1", null, "suggestion"),
      issue("contextChain[0].text", "Текст 1", null, "error"), issue("contextChain[1]", fact(2), null, "unchecked")]));
    const first = within(screen.getByRole("article", { name: "История 1" }));
    expect(first.getByText("Ошибка")).toBeVisible();
    await user.click(first.getByText("Отложить"));
    expect(data().reviews![0].decisions).toEqual([
      { path: "contextChain[0].title", action: "deferred" }, { path: "contextChain[0].text", action: "deferred" },
    ]);
    expect(first.getByText("Отложено")).toBeVisible();
    expect(within(screen.getByRole("article", { name: "История 2" })).getByText("Отложить")).toBeVisible();
  });

  it("показывает только две спорные истории из пяти, откладывает одну и принимает проверенную замену другой", async () => {
    const form = { ...reviewForm(), contextChain: [1, 2, 3, 4, 5].map(fact) };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    const corrected = { ...fact(4), text: "Вошёл в шорт-лист", sources: [{ title: "Архив премии", url: "https://example.org/work" }] };
    paste(factReport(snapshot, ["contextChain[0]", "contextChain[2]", "contextChain[4]"], [
      issue("contextChain[1]", fact(2), null, "unconfirmed"), issue("contextChain[3]", fact(4), corrected),
    ]));
    expect(screen.getByText("Подтверждено фактов: 3 из 5")).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByText("Оставить текущее")).not.toBeInTheDocument();
    expect(screen.queryByText("Выбрать подтверждённые исправления")).not.toBeInTheDocument();
    const missing = within(screen.getByRole("article", { name: "История 2" }));
    await user.click(missing.getByText("Отложить"));
    expect(missing.getByText(/отложен/i)).toBeVisible();
    expect(data().contextChain).toEqual(form.contextChain);
    const mistake = within(screen.getByRole("article", { name: "История 4" }));
    expect(mistake.getByText("Вошёл в шорт-лист")).toBeVisible();
    expect(mistake.getByRole("link", { name: "Архив премии" })).toHaveAttribute("href", "https://example.org/work");
    await user.click(mistake.getByText("Принять исправление"));
    expect(data().contextChain![3]).toEqual(corrected);
    expect(screen.getByText("Подтверждено фактов: 4 из 5")).toBeVisible();
    await user.click(missing.getByText("Исключить факт"));
    expect(data().contextChain).toEqual([fact(1), fact(3), corrected, fact(5)]);
    expect(screen.getByText("Подтверждено фактов: 4 из 4")).toBeVisible();
    expect(data().progress.review).toBe("processed");
    await user.click(screen.getByText("Отменить исправления"));
    expect(data().contextChain![1]).toEqual(fact(2));
    expect(within(screen.getByRole("article", { name: "История 2" })).getByText("Отложено")).toBeVisible();
  });

  it("даёт точечно перепроверить пропущенное и убрать последний факт с подтверждением закрепления", async () => {
    const form = { ...reviewForm(), contextChain: [fact(1)], locks: ["contextChain[0].text"] };
    const snapshot = buildReviewSnapshot(10, form);
    const { user, data } = setup({ ...form, reviews: [{ snapshot }] });
    paste(reportFor(snapshot));
    expect(screen.getByText("Подтверждено фактов: 0 из 1")).toBeVisible();
    expect(screen.getByText(/можно опубликовать без подтверждения №7/i)).toBeVisible();
    const entry = within(screen.getByRole("article", { name: "История 1" }));
    await user.click(entry.getByText("Перепроверить"));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(data().reviews!.at(-1)!.snapshot.focus).toEqual(["contextChain[0]"]);
    await user.click(entry.getByText("Исключить факт"));
    expect(data().contextChain).toEqual([fact(1)]);
    await user.click(entry.getByText("Подтвердить исключение"));
    expect(data().contextChain).toEqual([]);
    expect(data().progress.chain).toBe("processed");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    await user.click(screen.getByText("Отменить исправления"));
    expect(data().locks).toEqual(["contextChain[0].text"]);
  });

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
    const number = within(screen.getByRole("article", { name: "Номер в цикле" }));
    await user.click(number.getByText("Изменить вручную"));
    fireEvent.change(number.getByRole("spinbutton", { name: "Новое значение" }), { target: { value: "2" } });
    await user.click(number.getByText("Проверить и применить"));
    await user.click(number.getByText("Подтвердить замену"));
    expect(data().book.series).toMatchObject({ name: "Цикл", number: 1 });
    await user.click(screen.getByLabelText("Выбрать Название цикла"));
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
    expect(screen.getByText("Обновился счётчик: 555")).not.toBeVisible();
    await user.click(screen.getByText("Общие замечания и результаты проверки · 1"));
    expect(screen.getByText("Обновился счётчик: 555")).toBeVisible();
    expect(data().book.ratings).toBeUndefined();
    expect(screen.getByText(/допустимо не более 3/i)).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
    const row = screen.getByRole("article", { name: "Как читать" });
    expect(within(row).getByText("Вслух")).toBeVisible();
    expect(within(row).getByText("По главам")).toBeVisible();
    await user.click(within(row).getByText("Обоснование и источники"));
    expect(within(row).getByRole("link", { name: "Текст" })).toHaveAttribute("href", "https://example.org/work");
    await user.click(screen.getByText("Выбрать подтверждённые исправления"));
    expect(screen.getByLabelText("Выбрать Как читать")).toBeChecked();
    expect(screen.getByLabelText("Выбрать Вводная фраза")).not.toBeChecked();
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
    const row = within(screen.getByRole("article", { name: "Что знать до чтения" }));
    await user.click(row.getByText("Изменить вручную"));
    fireEvent.change(row.getByLabelText("Новое значение JSON"), { target: { value: '["Введение"]' } });
    await user.click(row.getByText("Проверить и применить"));
    expect(data().guide?.before).toEqual(["Введение"]);
    const other = within(screen.getByRole("article", { name: "Вводная фраза" }));
    await user.click(other.getByText("Отклонить"));
    fireEvent.change(other.getByLabelText("Причина отклонения"), { target: { value: "Сверено" } });
    await user.click(other.getByText("Подтвердить отклонение"));
    expect(data().reviews![0].decisions?.[1]).toMatchObject({ action: "rejected", comment: "Сверено" });
    await user.click(other.getByText(/Отклонено/));
    await user.click(other.getByText("Перепроверить"));
    await user.click(screen.getByText("Скопировать промпт проверки"));
    expect(data().reviews?.[1].snapshot.focus).toEqual(["guide.short_hook"]);
    expect(data().reviews?.[0].report).toBeTruthy();
  });
});
