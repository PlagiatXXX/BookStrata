import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

describe("Сводка паспорта №1", () => {
  const url = "https://example.org/book";
  const source = { id: "s1", title: "Карточка книги", url, date: "2026-12-27", status: "read",
    scope: "Карточка", fields: ["ratings"], note: "Сводка" };
  const found = { ...source, id: "s11", title: "Литрес: серия", status: "found", scope: null, fields: [], note: "Проверить, продаётся ли книга" };
  const book = { title: "Каштанка", authors: ["А. П. Чехов"], originalTitle: null, firstYear: 1887, firstVolumeYear: null,
    serialYears: null, contents: [], series: null, genre: null, genreReason: null, tags: [], description: "Новое описание",
    edition: { format: "print", publisher: null, year: 2022, pages: null, isbn: null, age: null, translators: [], illustrators: [], compilers: [] },
    ratings: [{ site: "LiveLib", method: "visible", date: "2026-12-27", score: 3.9, scale: 5, count: null, ref: "s1" }],
    service: { representation: { status: "confirmed", refs: ["s1"], note: "Нужно сверить перевод." },
      restrictionsRU: { status: "unverified", refs: [], note: "Реестры не проверены." } } };
  const alerts = ["Важно: Сверьте год 2022 с экземпляром.", "Охват: изучены карточки.", "Словарь имён: Каштанка"];
  const raw = JSON.stringify({ id: "10", book, sources: [source, found], alerts,
    omissions: [{ path: "book.ratings.0.count", reason: "source_unavailable", comment: "Значение округлено" }] });

  async function pastePassport(text = raw, data = draftFixture().payload) {
    const user = userEvent.setup();
    render(<EditorialImport active="passport" data={{ ...data, cover: { coverPage: url } }} bookId={10} edit={save} savedVersion={2} />);
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    return user;
  }

  it("сразу показывает решения и кнопку, скрывает журнал поиска, но применяет источники и служебные данные", async () => {
    const user = await pastePassport();
    const summary = screen.getByRole("region", { name: "Сводка паспорта" });
    expect(summary).toHaveTextContent("Сверьте год 2022 с экземпляром.");
    expect(summary).toHaveTextContent(/LiveLib.*3,9.*нет точного числа оценок/);
    expect(summary).toHaveTextContent("Нужно сверить перевод.");
    expect(summary).toHaveTextContent("Ограничения в РФ не проверены");
    expect(summary).not.toHaveTextContent(/Охват|Словарь имён|продаётся ли/);
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    expect(screen.queryByText("Скопировать запрос на исправление")).toBeNull();
    const apply = screen.getByRole("button", { name: /Применить выбранное/ });
    for (const title of ["Новые данные", "Источники", "Служебная информация"]) {
      const panel = screen.getByText(title, { selector: "summary span" }).closest("details")!;
      expect(panel.open).toBe(false);
      expect(apply.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByText(found.note)).not.toBeVisible();
    await user.click(apply);
    expect(save.mock.calls[0][0]).toMatchObject({ book: { description: book.description, ratings: book.ratings, service: book.service },
      sources: [source, found], alerts: { passport: alerts }, omissions: [{ path: "book.ratings[0].count" }] });
  });

  it("не повторяет в сводке прошлые решения, но сохраняет их при объединении замечаний", async () => {
    const data = draftFixture().payload;
    const old = "Важно: Проверить переводчика.";
    data.alerts = { passport: [old] };
    const user = await pastePassport(raw, data);
    const summary = screen.getByRole("region", { name: "Сводка паспорта" });
    expect(summary).not.toHaveTextContent("Проверить переводчика.");
    expect(summary).toHaveTextContent("Сверьте год 2022 с экземпляром.");
    await user.click(screen.getByLabelText("Применить alerts"));
    await user.click(screen.getByRole("button", { name: /Применить выбранное/ }));
    expect(save.mock.calls[0][0].alerts.passport).toEqual([old, ...alerts]);
  });

  it("выделяет расхождение из старого ответа без маркера и оставляет защищённый текст без замены", async () => {
    const data = draftFixture().payload;
    data.book.description = "Описание редактора";
    data.locks = ["book.description"];
    const user = await pastePassport(JSON.stringify({ id: "10", book, sources: [source],
      alerts: ["edition.year: указан 2022 год. Есть допечатки 2024 (https://example.org/2024). Год экземпляра сверить.", "Словарь имён: Каштанка"] }), data);
    const summary = screen.getByRole("region", { name: "Сводка паспорта" });
    expect(summary).toHaveTextContent(/Год издания.*2022.*2024/);
    expect(summary).not.toHaveTextContent(/https:|Словарь имён/);
    expect(screen.getByText("Описание редактора")).toBeVisible();
    await user.click(screen.getByText("Новые данные", { selector: "summary span" }));
    await user.click(screen.getByLabelText("Применить book.firstYear"));
    await user.click(screen.getByRole("button", { name: /Применить выбранное/ }));
    expect(save.mock.calls[0][0].book.description).toBe("Описание редактора");
    expect(save.mock.calls[0][0].book.firstYear).toBeUndefined();
  });
});

it.each([
  [4, "chain"], [5, "insights"], [6, "characters"],
] as const)("копирует запрос №%i со старыми фактами без источников и цитатой без вида", async (step, active) => {
  const user = userEvent.setup();
  const data = draftFixture().payload;
  const facts = [1, 2, 3].map(n => ({ icon: "menu_book", title: `История ${n}`, text: `Подробности ${n}` }));
  const quote = { icon: "format_quote", title: "Из предисловия", text: "Цитата" };
  data.contextChain = [...facts, quote];
  const original = structuredClone(data);
  render(<EditorialImport active={active} data={data} bookId={10} edit={save} savedVersion={2} />);

  const copy = screen.getByRole("button", { name: `Скопировать запрос №${step}` });
  expect(copy).toBeEnabled();
  await user.click(copy);
  const prompt = await navigator.clipboard.readText();
  expect(JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)).usedFacts).toEqual([
    ...facts.map(fact => ({ ...fact, sources: [] })), { ...quote, sources: [] },
  ]);
  expect(save).toHaveBeenCalledWith({ ...original, progress: { ...original.progress, [active]: "in_progress" } });
});

describe("Сверка фактов №4", () => {
  const facts = [1, 2, 3, 4, 5].map(n => ({ icon: "menu_book", title: `История ${n}`, text: `Подробности ${n}`,
    sources: [{ title: `Письмо ${n}`, url: `https://example.org/letter/${n}`, place: `Страница ${n}` }] }));
  const quote = { ...facts[0], title: "Из предисловия", icon: "format_quote", quoteKind: "work" };
  const response = (contextChain: unknown[], alerts: string[] = []) => JSON.stringify({ id: "10", alerts, contextChain });
  async function paste(text: string, data = draftFixture().payload) {
    const user = userEvent.setup();
    const props = { active: "chain" as const, data, bookId: 10, edit: save, savedVersion: 2 };
    const view = render(<EditorialImport {...props} />);
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    return { user, change: (next: typeof data) => view.rerender(<EditorialImport {...props} data={next} />) };
  }

  it("сохраняет выбранные экранизации и ссылку с Goodreads несмотря на рекомендации", async () => {
    const movies = facts.slice(0, 2).map(item => ({ ...item, icon: 'movie', sources: [{ title: 'Издание', url: 'https://www.goodreads.com/book/show/1' }] }));
    const { user } = await paste(response(movies));
    expect(screen.getByText(/Goodreads: по возможности/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Применить выбранное (2)' }));
    expect(save.mock.calls[0][0].contextChain).toEqual(movies);
  });

  it("рекомендует выбрать одну экранизацию и сохраняет исходник после правки значка", async () => {
    const movies = facts.slice(0, 2).map(item => ({ ...item, icon: "movie" }));
    const raw = response([...movies, facts[2], quote]);
    const { user } = await paste(raw);
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeEnabled();
    expect(screen.getByRole("alert")).toHaveTextContent(/одну экранизацию/);
    expect(screen.getAllByText("Для страницы автора")).toHaveLength(2);
    expect(screen.getAllByRole("combobox")).toHaveLength(3);
    const picker = screen.getByRole("combobox", { name: "Значок: История 2" });
    expect(picker).toHaveValue("movie");
    expect(within(picker).queryByRole("option", { name: /цитата/i })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "История 3" }));
    await user.selectOptions(picker, "history_edu");
    expect(screen.getByText("Для страницы автора")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    await user.click(screen.getByRole("button", { name: "Применить выбранное (3)" }));
    expect(save.mock.calls[0][0].contextChain).toEqual([movies[0], { ...facts[1], icon: "history_edu" }, quote]);
  });

  it("разрешает снять лишнее достижение и не включает служебные замечания в число фактов", async () => {
    const awards = facts.slice(0, 2).map(item => ({ ...item, icon: "flag" }));
    const alerts = ["Справка: сводка тиражей", "Важно: Сверить год награды"];
    const { user } = await paste(response(awards, alerts));
    expect(screen.getByRole("alert")).toHaveTextContent(/один факт о достижениях/);
    expect(screen.getByText("Новые данные").closest("summary")).toHaveTextContent("Новые данные · 2");
    expect(screen.getByText("Справка: сводка тиражей").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByRole("note")).toHaveTextContent("Сверить год награды");
    await user.click(screen.getByRole("checkbox", { name: "История 1" }));
    await user.click(screen.getByRole("button", { name: "Применить выбранное (1) и служебные данные" }));
    expect(save.mock.calls[0][0]).toMatchObject({ contextChain: [awards[1]], alerts: { chain: alerts } });
  });

  it("показывает порядок выбранных фактов с приоритетом книги, отдельной цитатой и без источников", async () => {
    const first = { ...facts[0], icon: "person" };
    const last = { ...facts[2], icon: "public" };
    const { user } = await paste(response([first, facts[1], quote, last]));
    await user.click(screen.getByRole("button", { name: "Предпросмотр выбранных фактов" }));
    const preview = within(screen.getByRole("region", { name: "Предпросмотр выбранных фактов" }));
    expect(preview.getByRole("heading")).toHaveTextContent("История 2");
    expect(preview.getByText("Из предисловия").closest("blockquote")).toHaveTextContent(quote.text);
    expect(preview.queryByText(/Письмо/)).toBeNull();
    const node = preview.getByRole("button", { name: last.title });
    expect(node.querySelector(".material-symbols-outlined")).not.toBeNull();
    await user.click(node);
    expect(preview.getByText(last.text)).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "История 2" }));
    expect(preview.getByRole("heading")).toHaveTextContent(first.title);
    expect(preview.queryByText(facts[1].title)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("при замене защищённой подборки правка значка не меняет согласованный выбор", async () => {
    const old = { ...draftFixture().payload, contextChain: [quote], locks: ["contextChain[0].text"] };
    const { user } = await paste(response(facts.slice(0, 2)), old);
    const picker = screen.getByRole("combobox", { name: "Значок: История 2" });
    expect(picker).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /Заменить защищённ.*список/ }));
    await user.click(screen.getByRole("checkbox", { name: "История 1" }));
    await user.selectOptions(picker, "theater_comedy");
    expect(screen.getByText("Для страницы автора")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Применить выбранное (1)" }));
    expect(save.mock.calls[0][0].contextChain).toEqual([{ ...facts[1], icon: "theater_comedy" }]);
  });

  it("сохраняет частичный выбор при возврате значка из черновика", async () => {
    const film = { ...facts[0], icon: "movie" };
    const old = { ...draftFixture().payload, contextChain: [film, facts[1]] };
    const { user } = await paste(response([{ ...film, icon: "history_edu" }, facts[1]]), old);
    await user.click(screen.getByRole("checkbox", { name: "Заменить список выбранными пунктами" }));
    await user.click(screen.getByRole("checkbox", { name: "История 2" }));
    await user.selectOptions(screen.getByLabelText("Значок: История 1"), "movie");
    expect(screen.getByRole("checkbox", { name: "История 2" })).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Применить выбранное (1)" }));
    expect(save.mock.calls[0][0].contextChain).toEqual([film]);
  });

  it("переносит защиту текста при смене только значка и сдвиге факта", async () => {
    const old = { ...draftFixture().payload, contextChain: facts.slice(0, 2), locks: ["contextChain[1].text"] };
    const { user } = await paste(response([facts[1], facts[2]]), old);
    await user.click(screen.getByRole("checkbox", { name: /Заменить защищённ.*список/ }));
    await user.selectOptions(screen.getByLabelText("Значок: История 2"), "person");
    await user.click(screen.getByRole("button", { name: "Применить выбранное (2)" }));
    expect(save.mock.calls[0][0].locks).toEqual(["contextChain[0].text"]);
  });

  it("повторный импорт не считает уже известные замечания ещё одним фактом", async () => {
    const alerts = ["Справка: найдено в интервью"];
    const old = { ...draftFixture().payload, contextChain: [facts[0]], alerts: { chain: alerts } };
    await paste(response([facts[0]], alerts), old);
    expect(screen.getByText("Без изменений").closest("summary")).toHaveTextContent("Без изменений · 1");
    expect(screen.getByText("Замечания", { selector: "summary span" }).closest("details")).not.toHaveAttribute("open");
  });

  it("даёт выбрать три истории из пяти по заголовку и отдельно раскрыть текст с источниками", async () => {
    const raw = `1. История 1\n\n\`\`\`json\n${response(facts)}\n\`\`\``;
    const { user, change } = await paste(raw);
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    expect(screen.queryByText(/Нужен один полный объект/)).toBeNull();
    for (const item of facts) expect(screen.getByRole("checkbox", { name: item.title })).toBeChecked();
    const details = screen.getByText("Подробности 2").closest("details")!;
    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent("Письмо 2");
    expect(details).toHaveTextContent("Страница 2");
    expect(details).toHaveTextContent(facts[1].sources[0].url);
    await user.click(details.querySelector("summary")!);
    expect(details).toHaveAttribute("open");
    await user.click(screen.getByRole("checkbox", { name: "История 2" }));
    await user.click(screen.getByRole("checkbox", { name: "История 4" }));
    expect(screen.getByText(/Выбрано: 3 из 5/)).toBeVisible();
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByText("Применить выбранное (3)"));
    const after = save.mock.calls[0][0];
    expect(after.contextChain).toEqual([facts[0], facts[2], facts[4]]);
    change(after);
    await user.click(screen.getByText("Отменить применение"));
    expect(save.mock.calls[1][0]).toEqual(draftFixture().payload);
  });

  it("позволяет отказаться и от факта, и от цитаты без объяснения", async () => {
    const { user } = await paste(response([facts[0], quote]));
    await user.click(screen.getByRole("checkbox", { name: "История 1" }));
    await user.click(screen.getByRole("checkbox", { name: /Цитата.*Из предисловия/ }));
    expect(screen.queryByRole("button", { name: /Предпросмотр выбранных/ })).toBeNull();
    await user.click(screen.getByText("Завершить сравнение без замены"));
    expect(save.mock.calls[0][0].contextChain ?? []).toEqual([]);
    expect(save.mock.calls[0][0].omissions).toBeUndefined();
  });

  it("отдельно показывает применение служебных данных, когда все факты сняты", async () => {
    const { user } = await paste(response([facts[0]], ["Проверить даты"]));
    await user.click(screen.getByRole("checkbox", { name: "История 1" }));
    expect(screen.getByText("Выбрано: 0 из 1")).toBeVisible();
    expect(screen.queryByText("Применить выбранное (1)")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Применить только служебные данные" }));
    expect(save.mock.calls[0][0].contextChain ?? []).toEqual([]);
    expect(save.mock.calls[0][0].alerts.chain).toEqual(["Проверить даты"]);
  });

  it("считает факты отдельно от служебных данных при совместном применении", async () => {
    const { user } = await paste(response([facts[0]], ["Проверить даты"]));
    await user.click(screen.getByRole("button", { name: "Применить выбранное (1) и служебные данные" }));
    expect(save.mock.calls[0][0].contextChain).toEqual([facts[0]]);
    expect(save.mock.calls[0][0].alerts.chain).toEqual(["Проверить даты"]);
  });

  it("не переносит выбранное и не заменяет закреплённое без подтверждения после изменения формы", async () => {
    const { user, change } = await paste(response(facts));
    const newer = { ...draftFixture().payload, contextChain: [quote], locks: ["contextChain[0].text"] };
    change(newer);
    expect(screen.queryByText(/Применить выбранное/)).toBeNull();
    await user.click(screen.getByText("Проверить повторно"));
    const replace = screen.getByRole("checkbox", { name: /Заменить защищённ.*список/ });
    expect(replace).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "История 1" })).toBeDisabled();
    expect(screen.queryByText("Оставить закреплённые значения")).toBeNull();
    await user.click(replace);
    await user.click(screen.getByRole("checkbox", { name: "История 3" }));
    await user.click(screen.getByText("Применить выбранное (4)"));
    expect(save.mock.calls[0][0].contextChain).toEqual([facts[0], facts[1], facts[3], facts[4]]);
  });

  it("оставляет исходник и выбор соседей при исправлении отдельного пункта полного ответа", async () => {
    const raw = `1. Истории\n\`\`\`json\n${response([facts[0], { ...facts[1], sources: [] }, facts[2]])}\n\`\`\``;
    const { user } = await paste(raw);
    expect(screen.getByText("Подробности 2").closest("details")).not.toHaveAttribute("open");
    expect(screen.queryByRole("checkbox", { name: "История 2" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "История 1" }));
    await user.click(screen.getByLabelText("Исправить contextChain[1]"));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: JSON.stringify(facts[1]) } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    expect(screen.getByRole("checkbox", { name: "История 1" })).not.toBeChecked();
    await user.click(screen.getByText("Применить выбранное (2)"));
    expect(save.mock.calls[0][0].contextChain).toEqual([facts[1], facts[2]]);
  });

  it.each([false, true])("после исправления сохраняет выбор соседей, но запрашивает замену заново (закрепление: %s)", async locked => {
    const { user } = await paste(response(facts), { ...draftFixture().payload, contextChain: [quote], locks: locked ? ["contextChain[0].text"] : [] });
    const replace = () => screen.getByRole("checkbox", { name: /Заменить .*список/ });
    await user.click(replace());
    await user.click(screen.getByRole("checkbox", { name: "История 2" }));
    await user.click(screen.getByRole("checkbox", { name: "История 4" }));
    const corrected = { ...facts[2], text: "Исправленная история" };
    await user.click(screen.getByText("Подробности 3").closest("details")!.querySelector("summary")!);
    await user.click(screen.getByLabelText("Исправить contextChain[2]"));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: JSON.stringify(corrected) } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(replace()).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "История 1" })).toBeDisabled();
    expect(screen.getByText("Завершить сравнение без замены")).toBeVisible();
    await user.click(replace());
    expect(screen.getByRole("checkbox", { name: "История 2" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "История 4" })).not.toBeChecked();
    await user.click(screen.getByText("Применить выбранное (3)"));
    expect(save.mock.calls[0][0].contextChain).toEqual([facts[0], corrected, facts[4]]);
  });

  it("отменяет сверку новых фактов без редактирования старого списка", async () => {
    const { user } = await paste(response(facts), { ...draftFixture().payload, contextChain: [quote] });
    await user.click(screen.getByRole("checkbox", { name: /Заменить список/ }));
    await user.click(screen.getByText("Отменить"));
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Ответ модели")).toBeNull();
  });

  it("сообщает о сломанном блоке кода без изменения прогресса книги", async () => {
    await paste("1. История\n```json\nстрока вместо JSON\n```");
    expect(screen.getByText(/один полный объект JSON/)).toBeVisible();
    expect(screen.queryByText(/Применить выбранное/)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});

describe("Сверка смысловых блоков №5", () => {
  const terms = [
    { term: "Ночь дьявола", definition: "Так называют вечер накануне Хеллоуина." },
    { term: "Всадники", definition: "Школьное прозвище Майкла и трёх его друзей." },
    { term: "Тандер-Бэй", definition: "Родной город героев на берегу Атлантики." },
  ];
  const questions = [
    "Что Майкл считает доказательством вины Рики?",
    "Как страх влияет на выбор Рики?",
    "Как изменилась бы жизнь Всадников без влияния их семей?",
  ];
  const sources = ["Страница книги", "Пролог", "Аннотация", "История праздника"].map((title, i) => ({
    title, url: `https://example.org/material/${i}`, scope: "Контекст романа",
  }));
  const alerts = ["Важно: Сверить перевод названий.", "Справка: Доступен пролог.",
    "Справка: Отсылка к Апокалипсису не подтверждена автором.", "Справка: Изучена аннотация."];
  const raw = JSON.stringify({ id: "10", insights: { terms, questions, frameworks: [], practices: [], evidence: null }, sources, alerts });

  async function pasteInsights(overrides: Partial<ReturnType<typeof draftFixture>["payload"]> = {}, text = raw) {
    const user = userEvent.setup();
    const data = { ...draftFixture().payload, book: { title: "Испорченный", authors: ["Пенелопа Дуглас"] }, ...overrides };
    render(<EditorialImport active="insights" data={data} bookId={10} edit={save} savedVersion={2} />);
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    return user;
  }

  it("сохраняет снятую галочку после промежуточной ошибки соседнего вопроса", async () => {
    const user = await pasteInsights();
    await user.click(screen.getByRole("checkbox", { name: questions[0] }));
    await user.click(screen.getByRole("button", { name: "Исправить вопрос 2" }));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: '"Что?"' } });
    await user.click(screen.getByText("Проверить повторно"));
    await user.click(screen.getByLabelText("Исправить insights.questions[1]"));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: JSON.stringify(questions[1]) } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(screen.getByRole("checkbox", { name: questions[0] })).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Применить выбранное \(5\)/ })).toBeEnabled();
  });

  it("показывает понятные подписи нон-фикшна без пустых строк и сохраняет данные", async () => {
    const framework = { name: "Цикл", editorialName: false, essence: "Повторная проверка результата.", ordered: true, steps: [], useCase: null };
    const user = await pasteInsights({}, JSON.stringify({ ...JSON.parse(raw), insights: {
      terms: [], questions: [], frameworks: [framework], practices: [], evidence: null,
    } }));
    expect(screen.getByText("Повторная проверка результата.").closest("dl")).toHaveTextContent("Суть");
    expect(screen.queryAllByText(/^(Пусто|editorialName:|useCase:|steps:|ordered:|true|false)$/)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /Применить выбранное \(1\)/ }));
    expect(save.mock.calls[0][0].insights.frameworks).toEqual([framework]);
  });

  it("показывает две непустые группы и шесть пунктов без пустой колонки черновика", async () => {
    await pasteInsights();
    expect(screen.getByText("Новые данные").closest("summary")).toHaveTextContent("Новые данные · 2");
    const section = screen.getByRole("region", { name: "Запрос №5 и импорт" });
    expect(section).toHaveTextContent("Термины · 3");
    expect(section).toHaveTextContent("Вопросы для обсуждения · 3");
    expect(screen.getByRole("button", { name: /Применить выбранное \(6\)/ })).toBeEnabled();
    expect(screen.queryAllByText(/^(В черновике|Пусто|Расхождения|Защищённые поля|Без изменений|Не удалось определить)$/)).toHaveLength(0);
    expect(screen.queryAllByText(/^(term:|definition:|insights)$/)).toHaveLength(0);
  });

  it("сворачивает источники и замечания, но сразу показывает решение для редактора", async () => {
    await pasteInsights();
    for (const title of ["Источники", "Замечания"]) {
      const summary = screen.getByText(title, { selector: "summary span" }).closest("summary")!;
      expect(summary).toHaveTextContent(`${title} · 4`);
      expect(summary.closest("details")).not.toHaveAttribute("open");
    }
    expect(screen.getByRole("note")).toHaveTextContent("Сверить перевод названий.");
    expect(screen.getByText("Справка: Доступен пролог.").closest("details")).not.toHaveAttribute("open");
    const materials = screen.getByText(sources[0].title).closest("details")!;
    expect(materials).toHaveTextContent("Смысловые блоки");
  });

  it("раскрывает определение независимо от галочки и применяет выбор из обоих списков", async () => {
    const user = await pasteInsights();
    const definition = screen.getByText(terms[1].definition).closest("details")!;
    expect(definition).not.toHaveAttribute("open");
    await user.click(definition.querySelector("summary")!);
    expect(definition).toHaveAttribute("open");
    const term = screen.getByRole("checkbox", { name: terms[1].term });
    expect(term).toBeChecked();
    await user.click(term);
    expect(screen.getByRole("button", { name: /Применить выбранное \(5\)/ })).toBeEnabled();
    await user.click(screen.getByRole("checkbox", { name: questions[0] }));
    await user.click(screen.getByRole("button", { name: /Применить выбранное \(4\)/ }));
    const after = save.mock.calls[0][0];
    expect(after.insights).toMatchObject({ terms: [terms[0], terms[2]], questions: [questions[1], questions[2]] });
    expect(after.sources).toEqual(sources.map(source => ({ ...source, step: "insights" })));
    expect(after.alerts.insights).toEqual(alerts);
  });

  it("считает только пункты тех списков, замену которых подтвердили", async () => {
    const old = { terms: [terms[2]], questions: [questions[0]] };
    const user = await pasteInsights({ insights: old, locks: ["insights.questions"] });
    expect(screen.getByRole("button", { name: "Применить только служебные данные" })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: questions[1] })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: /Заменить термины/ }));
    await user.click(screen.getByRole("checkbox", { name: terms[1].term }));
    const replace = screen.getByRole("checkbox", { name: /Заменить защищённые вопросы/ });
    await user.click(replace);
    expect(screen.getByRole("button", { name: /Применить выбранное \(5\)/ })).toBeEnabled();
    await user.click(replace);
    await user.click(screen.getByRole("button", { name: /Применить выбранное \(2\)/ }));
    expect(save.mock.calls[0][0].insights).toEqual({ terms: [terms[0], terms[2]], questions: old.questions });
  });

  it("после исправления одного вопроса сохраняет исходный ответ и выбор остальных пунктов", async () => {
    const user = await pasteInsights();
    await user.click(screen.getByRole("checkbox", { name: terms[0].term }));
    await user.click(screen.getByRole("button", { name: "Исправить вопрос 2" }));
    const revised = "Что мешает Рике доверять Майклу?";
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: JSON.stringify(revised) } });
    await user.click(screen.getByRole("button", { name: "Проверить повторно" }));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    expect(screen.getByRole("checkbox", { name: terms[0].term })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: revised })).toBeChecked();
  });
});

describe("Повторное сравнение гида №2", () => {
  const source = { title: "Издатель", url: "https://example.org/book", scope: "Первая глава" };
  const old = { short_hook: "Прежняя фраза", howToRead: "Было", before: ["Предисловие"],
    likes: [{ preference: "Любителям рассказов", reason: "Короткая форма" }],
    friction: [{ preference: "Тем, кто ждёт романа", reason: "Один вечер" }] };
  const updated = { ...guide, likes: [{ preference: "Любителям загадок", reason: "У каждого своя версия" }],
    friction: [{ preference: "Тем, кто ждёт погонь", reason: "Все остаются в купе" }] };
  const note = "Охват: прочитана ещё одна глава.";
  const raw = JSON.stringify({ id: "10", guide: updated, sources: [{ ...source, scope: "Вторая глава" }], alerts: [note] });

  async function compareGuide(locks: string[] = [], text = raw) {
    const user = userEvent.setup();
    const data = { ...draftFixture().payload, guide: old, locks, sources: [{ ...source, step: "guide" as const }],
      alerts: { guide: ["Старое замечание"] } };
    const view = render(<EditorialImport active="guide" data={data} bookId={10} edit={save} savedVersion={2} />);
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    return { user, data, view };
  }

  it("показывает пять содержательных расхождений, скрывает подробности и применяет всё одной кнопкой", async () => {
    const { user } = await compareGuide();
    expect(screen.getByText("Расхождения").closest("summary")).toHaveTextContent("Расхождения · 5");
    expect(screen.queryByText(/preference:/)).toBeNull();
    expect(screen.getByText("Любителям загадок")).toBeVisible();
    expect(screen.getByText(note)).not.toBeVisible();
    expect(screen.getByText(source.url)).not.toBeVisible();
    await user.click(screen.getByText("Источники", { selector: "summary span" }));
    expect(screen.getByText(source.url)).toBeVisible();
    expect(screen.getByText(/Первая глава Вторая глава/)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Принять все изменения" }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0]).toMatchObject({ guide: updated, alerts: { guide: ["Старое замечание", note] },
      sources: [{ url: source.url, scope: "Первая глава\nВторая глава" }] });
  });

  it("одним нажатием не заменяет защищённые поля, даже внутри списка; можно отменить применение", async () => {
    const { user, data } = await compareGuide(["guide.short_hook", "guide.likes[0].reason"]);
    await user.click(screen.getByRole("button", { name: "Принять все изменения" }));
    expect(save.mock.calls[0][0].guide).toEqual({ ...updated, short_hook: old.short_hook, likes: old.likes });
    expect(save.mock.calls[0][0].locks).toEqual(data.locks);
    await user.click(screen.getByText("Отменить применение"));
    expect(save.mock.calls[1][0]).toEqual(data);
  });

  it("сохраняет ручной выбор текста и позволяет снять источники и замечания", async () => {
    const { user, data } = await compareGuide();
    await user.click(screen.getByLabelText("Применить guide.howToRead"));
    for (const [label, path] of [["Источники", "sources"], ["Замечания", "alerts"]]) {
      await user.click(screen.getByText(label, { selector: "summary span" }));
      await user.click(screen.getByLabelText(`Применить ${path}`));
    }
    await user.click(screen.getByText("Применить выбранное (1)"));
    expect(save.mock.calls[0][0]).toMatchObject({ guide: { ...old, howToRead: updated.howToRead },
      alerts: data.alerts, sources: data.sources });
  });

  it("не предлагает массовую замену при ошибках и при устаревшем сравнении", async () => {
    const { user, data, view } = await compareGuide([], raw.replace('["Совет"]', '["1","2","3","4"]'));
    expect(screen.queryByRole("button", { name: "Принять все изменения" })).toBeNull();
    await user.click(screen.getByText("Отменить"));
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => raw } });
    expect(screen.getByRole("button", { name: "Принять все изменения" })).toBeVisible();
    view.rerender(<EditorialImport active="guide" data={{ ...data, locks: ["guide"] }} bookId={10} edit={save} savedVersion={2} />);
    expect(screen.queryByRole("button", { name: "Принять все изменения" })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});

describe("Сверка персонажей №6", () => {
  const base = { originalName: null, aliases: [], privateAliases: [], role: "main", traits: [], relations: [], quote: null };
  const characters = [
    { ...base, key: "c1", name: "Эрика Фэйн", originalName: "Erika Fane", aliases: ["Рика"], privateAliases: ["Эрика Файн"],
      description: "Выросла рядом с семьёй Кристов.", traits: ["наблюдательная"],
      relations: [{ to: "c7", label: "школьный друг" }, { to: "c2", label: "знаком с детства" }] },
    { ...base, key: "c7", name: "Ной", description: "Друг Рики в школьные годы.", role: "supporting" },
    { ...base, key: "c2", name: "Майкл Крист", description: "Старший сын в семье Кристов." },
  ];
  const alerts = ["Важно: Сверить написание имён.", "Справка: Изучен фрагмент."];
  const omissions = [1, 2].map(i => ({ path: `characters.${i}.quote`, reason: "not_confirmed", comment: "Нет подтверждения" }));
  const raw = JSON.stringify({ id: "10", characters, alerts, omissions });
  async function pasteHeroes(text = raw, data = { ...draftFixture().payload, characters: [] } as ReturnType<typeof draftFixture>["payload"]) {
    const user = userEvent.setup();
    render(<EditorialImport active="characters" data={data} bookId={10} edit={save} savedVersion={2} />);
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    return user;
  }

  it.each(["relations", "relations[0].label", "relations[0].to"])("сохраняет закрепление %s при смене адресата с той же подписью и новыми кодами", async field => {
    const data = { ...draftFixture().payload, locks: [`characters[0].${field}`], characters: [
      { key: "a", name: "Эрика Фэйн", relations: [{ to: "b", label: "школьный друг" }] },
      { key: "b", name: "Майкл Крист" }, { key: "c", name: "Ной" },
    ] };
    const incoming = [{ ...characters[0], relations: [characters[0].relations[0]] }, ...characters.slice(1)];
    const text = JSON.stringify({ id: "10", characters: incoming, alerts: [] });
    const user = await pasteHeroes(text, data);
    expect(screen.queryByRole("checkbox", { name: "Заменить защищённый список персонажей" })).not.toBeNull();
    await user.click(screen.getByText("Оставить закреплённые значения"));
    expect(screen.queryByRole("checkbox", { name: "Заменить список персонажей" })).not.toBeNull();
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    expect(save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("checkbox", { name: "Заменить список персонажей" }));
    await user.click(screen.getByRole("button", { name: "Применить выбранное (3)" }));
    expect(save.mock.calls[0][0].characters[0].relations).toEqual([{ to: "b", label: "школьный друг" }]);
    expect(save.mock.calls[0][0].locks).toEqual(data.locks);
  });

  it("при отсутствии адресата не подставляет его старый код другому персонажу", async () => {
    const data = { ...draftFixture().payload, locks: ["characters[0].relations"], characters: [
      { key: "a", name: "Эрика Фэйн", relations: [{ to: "c7", label: "друг" }] },
      { key: "c7", name: "Алексей" },
    ] };
    const user = await pasteHeroes(JSON.stringify({ id: "10", characters, alerts: [] }), data);
    await user.click(screen.getByText("Оставить закреплённые значения"));
    expect(screen.queryByText(/Алексей.*ответ/i)).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("восстанавливает пропавшую связь, не затирая другую закреплённую связь после перестановки", async () => {
    const data = { ...draftFixture().payload, locks: ["characters[0].relations[0].label", "characters[0].relations[1].label"], characters: [
      { key: "a", name: "Эрика Фэйн", relations: [{ to: "b", label: "друг" }, { to: "c", label: "одноклассник" }] },
      { key: "b", name: "Майкл Крист" }, { key: "c", name: "Ной" },
    ] };
    const incoming = [{ ...characters[0], relations: [{ to: "c7", label: "одноклассник" }] }, ...characters.slice(1)];
    const user = await pasteHeroes(JSON.stringify({ id: "10", characters: incoming, alerts: [] }), data);
    await user.click(screen.getByText("Оставить закреплённые значения"));
    expect(screen.queryByRole("checkbox", { name: "Заменить список персонажей" })).not.toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Заменить список персонажей" }));
    await user.click(screen.getByRole("button", { name: "Применить выбранное (3)" }));
    const after = save.mock.calls[0][0];
    expect(after.characters[0].relations).toEqual(expect.arrayContaining(data.characters[0].relations!));
    expect(after.locks).toHaveLength(2);
  });

  it("при перестановке адресатов сохраняет исходные связи, не дублируя их", async () => {
    const data = { ...draftFixture().payload, locks: ["characters[0].relations[0].label"], characters: [
      { key: "a", name: "Эрика Фэйн", relations: [{ to: "b", label: "друг" }] },
      { key: "b", name: "Майкл Крист" }, { key: "c", name: "Ной" },
    ] };
    const user = await pasteHeroes(JSON.stringify({ id: "10", characters, alerts: [] }), data);
    await user.click(screen.getByText("Оставить закреплённые значения"));
    await user.click(screen.getByRole("checkbox", { name: "Заменить список персонажей" }));
    await user.click(screen.getByRole("button", { name: "Применить выбранное (3)" }));
    const after = save.mock.calls[0][0];
    expect(after.characters[0].relations).toEqual([{ to: "c", label: "школьный друг" }, { to: "b", label: "друг" }]);
    expect(after.locks).toEqual(["characters[0].relations[1].label"]);
  });

  it("показывает сопоставленных и новых героев, пересчитывает именные связи и ждёт подтверждения замены", async () => {
    const data = { ...draftFixture().payload, characters: [
      { key: "75", characterId: 75, name: "Майкл Крист" }, { key: "81", characterId: 81, name: "Эрика Фэйн" },
    ] };
    const text = JSON.stringify({ id: "10", characters, alerts: [] });
    const user = await pasteHeroes(text, data);
    expect(screen.getByText("Совпало: 2 · Новых: 1 · Связей: 2")).toBeVisible();
    expect(screen.getAllByText("Есть в черновике")).toHaveLength(2);
    expect(screen.getByText("Новый").closest("summary")).toHaveTextContent("Ной");
    expect(screen.getByText("Майкл Крист — знаком с детства")).toBeVisible();
    const replace = screen.getByRole("checkbox", { name: "Заменить список персонажей" });
    expect(replace).not.toBeChecked();
    expect(save).not.toHaveBeenCalled();

    await user.click(replace);
    expect(screen.getByRole("checkbox", { name: "Майкл Крист" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Ной" }));
    expect(screen.getByText("Совпало: 2 · Новых: 0 · Связей: 1")).toBeVisible();
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    await user.click(screen.getByRole("button", { name: "Применить выбранное (2)" }));
    expect(save.mock.calls[0][0].characters).toMatchObject([
      { key: "81", characterId: 81, relations: [{ to: "75", label: "знаком с детства" }] },
      { key: "75", characterId: 75 },
    ]);
  });

  it("при неоднозначном совпадении показывает имена связей каждой стороны, но не разрешает замену", async () => {
    const data = { ...draftFixture().payload, characters: [
      { key: "75", characterId: 75, name: "Эрика Фэйн", relations: [{ to: "76", label: "брат" }] },
      { key: "76", characterId: 76, name: "Джон" }, { key: "77", characterId: 77, name: "Эрика Фэйн" },
    ] };
    await pasteHeroes(raw, data);
    expect(screen.getByText(/Неоднозначное совпадение/, { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Заменить список персонажей" })).toBeNull();
    const targets = screen.getAllByText("К кому:").map(label => label.nextElementSibling?.textContent);
    expect(targets).toEqual(["Джон", "Ной", "Майкл Крист"]);
    expect(screen.getByRole("button", { name: "Исправить characters" })).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("раскрывает главных, сворачивает второстепенных и служебные данные, не показывает пустые строки и коды", async () => {
    await pasteHeroes();
    expect(screen.getByText("Новые данные").closest("summary")).toHaveTextContent("Новые данные · 3");
    expect(screen.getByText(characters[0].description).closest("details")).toHaveAttribute("open");
    expect(screen.getByText(characters[1].description).closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("Эрика Файн").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("наблюдательная")).toBeInTheDocument();
    expect(screen.getByText("Майкл Крист — знаком с детства")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Сверить написание имён.");
    expect(screen.getByText(alerts[1]).closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("Ной: реплика").closest("details")).not.toHaveAttribute("open");
    expect(screen.queryAllByText(/^(key:|originalName:|traits:|main|supporting|c[127]|Пусто|В черновике|Расхождения|Не удалось определить)$/)).toHaveLength(0);
    expect(screen.queryByText("Скопировать запрос на исправление")).toBeNull();
  });

  it("пересчитывает связи и причины пропусков при каждом изменении выбора, сохраняя исходный ответ", async () => {
    const user = await pasteHeroes();
    const noah = screen.getByRole("checkbox", { name: "Ной" });
    expect(screen.getByRole("button", { name: /Применить выбранное \(3\)/ })).toBeEnabled();
    await user.click(noah);
    expect(screen.queryByText("Ной — школьный друг")).toBeNull();
    expect(screen.queryByText("Ной: реплика")).toBeNull();
    expect(screen.getByText("Майкл Крист: реплика")).toBeInTheDocument();
    await user.click(noah);
    expect(screen.getByText("Ной — школьный друг")).toBeInTheDocument();
    expect(screen.getByText("Ной: реплика")).toBeInTheDocument();
    await user.click(noah);
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(raw);
    await user.click(screen.getByRole("button", { name: /Применить выбранное \(2\)/ }));
    expect(save.mock.calls[0][0]).toMatchObject({
      characters: [{ ...characters[0], relations: [characters[0].relations[1]] }, characters[2]],
      omissions: [{ ...omissions[1], path: "characters[1].quote" }], alerts: { characters: alerts },
    });
  });

  it("не позволяет случайно исключить героя с привязкой и не переносит старый выбор на новый ответ", async () => {
    const data = { ...draftFixture().payload, characters: [{ ...characters[2], characterId: 23 }] };
    const user = await pasteHeroes(raw, data);
    await user.click(screen.getByRole("checkbox", { name: "Заменить список персонажей" }));
    expect(screen.getByRole("checkbox", { name: "Майкл Крист" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Ной" }));
    await user.click(screen.getByRole("button", { name: "Исправить персонажа «Эрика Фэйн»" }));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: JSON.stringify({ ...characters[0], description: "Рассказчица." }) } });
    await user.click(screen.getByText("Проверить повторно"));
    const replace = screen.getByRole("checkbox", { name: "Заменить список персонажей" });
    expect(replace).not.toBeChecked();
    await user.click(replace);
    expect(screen.getByRole("checkbox", { name: "Ной" })).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: /Применить выбранное \(2\)/ }));
    expect(save.mock.calls[0][0].characters[1].characterId).toBe(23);
  });
});

describe("Импорт в редактор", () => {
  it("сохраняет оригинал с разметкой и после ручной правки работает с чистым JSON", async () => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    const text = `Ответ:\n\`\`\`json\n${answer.replace('{', '{\\\n&#x20;')}\n\`\`\`\nКонец.`;
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    const area = screen.getByLabelText<HTMLTextAreaElement>("Ответ модели");
    expect(JSON.parse(area.value)).toEqual(JSON.parse(answer));
    await user.click(screen.getByLabelText("Исправить guide.before"));
    fireEvent.change(screen.getByLabelText("Новое значение JSON"), { target: { value: '["Новый совет"]' } });
    await user.click(screen.getByText("Проверить повторно"));
    expect(screen.getByLabelText("Исходный ответ")).toHaveValue(text);
    expect(JSON.parse(area.value).guide.before).toEqual(["Новый совет"]);
  });

  it.each([
    ['Текст:\n{\n"id": \\ошибка}', /Строка 3, символ 7:.*\\/],
    ['{"notes": ["один"', /Не закрыт массив.*notes/],
    [`${answer}\nДругой вариант:\n${answer}`, /несколько объектов/i],
  ])("показывает причину ошибки и не меняет черновик: %s", async (text, message) => {
    const user = start();
    await user.click(screen.getByText("Вставить ответ"));
    fireEvent.paste(screen.getByLabelText("Ответ модели"), { clipboardData: { getData: () => text } });
    expect(screen.getByText(message)).toBeVisible();
    expect(screen.getByLabelText("Ответ модели")).toHaveValue(text);
    expect(screen.queryByText(/Применить выбранное/)).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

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
    expect(screen.getByRole("checkbox", { name: "Заменить защищённый список персонажей" })).not.toBeChecked();
    await user.click(screen.getByText("Оставить закреплённые значения"));
    await user.click(screen.getByRole("checkbox", { name: "Заменить список персонажей" }));
    await user.click(screen.getByText("Применить выбранное (2)"));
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
