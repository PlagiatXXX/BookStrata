import { describe, expect, it } from "vitest";
import { draftFixture } from "./fixtures.test-utils";
import { applyImport, compareResponse, undoImport, type ImportStep } from "./compare";

const url = "https://example.org/book";
const work = { title: "Каштанка", authors: ["А. П. Чехов"], originalTitle: null, series: null, genre: null, tags: [], description: null };
const edition = { format: "print", publisher: null, year: null, pages: null, isbn: null, age: null, translators: [], illustrators: [], compilers: [] };
const guide = { short_hook: "Тёплая встреча", howToRead: null, likes: [], friction: [], before: ["Совет"] };
const base = { id: "10", work, edition, materials: [], notes: [] };
const check = { status: "unknown", refs: [], note: "Неизвестно" };
const book = { ...work, firstYear: 1887, firstVolumeYear: null, serialYears: null, contents: [], genreReason: null, edition,
  ratings: [], service: { representation: check, restrictionsRU: { ...check, status: "unverified" } } };
const passport = { id: "10", title: work.title, authors: work.authors, coverPage: url };
const data = draftFixture().payload;
const message = (response: object) => JSON.stringify({ id: "10", sources: [], alerts: [], ...response });
const options = (step: ImportStep, response: object) => compareResponse(data, step, step === 1 ? passport : base, message(response));

describe("Сравнение ответов №1–6", () => {
  it('готовит для читателей только выбранный анализ, отмена восстанавливает приватность старого', () => {
    const form = { ...data, dna: { analysis: 'Внутренняя заметка' } };
    const axis = { value: 30, level: 'preliminary', reason: 'По рецензии',
      sources: [{ type: 'рецензия', title: 'Отзыв', url, date: '2026-12-26', scope: 'Наблюдение' }] };
    const dna = { analysis: 'Текст для страницы цикла.', storyFocus: axis, pace: axis, darkness: axis,
      scope: axis, complexity: axis, emotionalWeight: axis };
    const result = compareResponse(form, 3, { ...base, guide }, JSON.stringify({ id: '10', dna, alerts: [] }));
    expect(result.errors).toEqual([]);
    expect(applyImport(form, result, ['dna.pace']).dna?.analysisPublic).toBeUndefined();
    const imported = applyImport(form, result, ['dna.analysis']);
    expect(imported.dna).toMatchObject({ analysis: dna.analysis, analysisPublic: true });
    expect(undoImport(form, imported, imported).dna).toEqual(form.dna);
    const edited = { ...imported, dna: { ...imported.dna, analysis: 'Позднейшая правка редактора.' } };
    expect(undoImport(form, imported, edited).dna).toEqual(edited.dna);
  });

  it("не переносит закреплённое имя по индексу на другого героя после смены порядка", () => {
    const hero = { originalName: null, aliases: [], privateAliases: [], role: "main", description: "Герой", traits: [], relations: [], quote: null, sources: [{ title: "Текст", url, scope: "Книга" }] };
    const characters = [{ ...hero, key: "a", name: "Иван" }, { ...hero, key: "b", name: "Лев" }];
    const form = { ...data, characters, locks: ["characters[0].name"] };
    const raw = JSON.stringify({ id: "10", characters: [...characters].reverse(), alerts: [] });
    const result = compareResponse(form, 6, { ...base, guide, usedFacts: [] }, raw);
    expect(result.errors.map(item => item.message).join(" ")).toMatch(/порядок/i);
    expect(applyImport(form, result, ["characters"]).characters).toEqual(characters);
  });
  it("при смене издания не предлагает перенос закреплённого ISBN в чужой выпуск", () => {
    const form = { ...data, book: { ...data.book, edition: { format: "print" as const, isbn: "111", pages: 480 } } };
    const result = compareResponse(form, 1, { ...passport, isbn: "111" }, message({ book: { ...book, edition: { ...edition, format: "ebook" } } }));
    expect(result.rows.find(row => row.path === "book.edition")).toMatchObject({ kind: "locked", replaceWhole: true });
  });

  it("не дублирует уже сохранённый источник паспорта без явного шага и не принимает занятый код", () => {
    const source = { id: "s1", title: "Книга", url, date: "2026-10-01", status: "read" as const, scope: "Карточка", fields: ["ratings"], note: "Проверено" };
    const form = { ...data, sources: [source] };
    const same = compareResponse(form, 1, passport, message({ book, sources: [source] }));
    expect(same.rows.find(row => row.path === "sources")?.kind).toBe("same");
    const changed = compareResponse(form, 1, passport, message({ book, sources: [{ ...source, title: "Другая книга" }] }));
    expect(changed.errors).toContainEqual(expect.objectContaining({ path: "sources" }));
  });
  it("при отмене оставляет вручную сопоставленного после импорта автора вместе с его именем", () => {
    const before = { ...data, book: { ...data.book, authors: ["Иванов", "Петров"], authorId: 17, authorIds: [17, null] } };
    const result = compareResponse(before, 1, { ...passport, authors: before.book.authors }, message({ book: { ...book, authors: ["Петров", "Иванов"] } }));
    const after = applyImport(before, result, ["book.authors"]);
    expect(after.book.authors).toEqual(["Петров", "Иванов"]);
    const now = { ...after, book: { ...after.book, authorId: 42, authorIds: [42, null] } };
    expect(undoImport(before, after, now).book).toEqual(now.book);
    expect(undoImport(before, after, after).book).toEqual(before.book);
  });

  it.each([
    { authors: ["Иванов", "ПЕТРОВ"], ids: [17, null] },
    { authors: ["Петров", "Иванов"], ids: [null, null] },
  ])("оставляет подтверждённые привязки неизменившихся позиций: $authors", ({ authors, ids }) => {
    const form = { ...data, book: { authors: ["Иванов", "Петров"], authorId: 17, authorIds: [17, 42] } };
    const result = compareResponse(form, 1, { ...passport, authors: form.book.authors }, message({ book: { ...book, authors } }));
    expect(result.rejected).toBe(false);
    expect(applyImport(form, result, ["book.authors"]).book).toEqual({ authors, authorId: ids[0], authorIds: ids });
  });

  it.each(["ebook", "audio"])("при переходе на %s показывает и применяет реквизиты только нового выпуска", format => {
    const form = { ...data, locks: [], book: { ...data.book, edition: { format: "print" as const, publisher: "А", pages: 480, translators: ["Переводчик"], isbn: "111" } } };
    const replacement = { ...edition, format, publisher: "Б" };
    const result = compareResponse(form, 1, { ...passport, isbn: "111" }, message({ book: { ...book, edition: replacement } }));
    expect(result.rows.find(row => row.path === "book.edition")).toMatchObject({ kind: "conflict", value: replacement });
    expect(applyImport(form, result, []).book.edition).toEqual(form.book.edition);
    expect(applyImport(form, result, ["book.edition"]).book.edition).toEqual(replacement);
  });

  it("изменение заголовка не меняет защищённые варианты названия", () => {
    for (const alternateTitles of [[], ["Перевод"]]) {
      const form = { ...data, locks: ["book.alternateTitles"], book: { ...data.book, alternateTitles } };
      const result = compareResponse(form, 1, passport, message({ book: { ...book, title: "Новое", originalTitle: work.title } }));
      expect(applyImport(form, result, ["book.title"]).book).toMatchObject({ title: "Новое", alternateTitles });
    }
  });

  it("смена ключа героя не раскрывает служебный псевдоним и не снимает привязку молча", () => {
    const form = { ...data, characters: [{ key: "old", name: "Иван", privateAliases: ["Барон"], characterId: 42 }] };
    const hero = { key: "new", name: "Иван", originalName: null, aliases: [], privateAliases: [], role: "main", description: "Герой", traits: [], relations: [], quote: null, sources: [{ title: "Текст", url, scope: "Книга" }] };
    for (const patch of [{ aliases: ["барон"] }, { originalName: "Барон" }, {}]) {
      const result = compareResponse(form, 6, { ...base, guide, usedFacts: [] }, JSON.stringify({ id: "10", characters: [{ ...hero, ...patch }], alerts: [] }));
      expect(result.errors.map(error => error.message).join(" ")).toMatch(Object.keys(patch).length ? /Служебное имя/ : /сопостав/i);
      expect(applyImport(form, result, ["characters"]).characters).toEqual(form.characters);
    }
  });

  it("переносит только выбранное, при повторе не предлагает уже принятые значения", () => {
    const form = { ...data, guide: { short_hook: "Свой вариант", howToRead: "Вслух", target_audience: "Прежний гид" } };
    const comparison = compareResponse(form, 2, base, message({ guide }));
    expect(comparison.selected).toEqual(["guide.before"]);
    expect(comparison.rows).toContainEqual(expect.objectContaining({ path: "guide.short_hook", kind: "conflict" }));
    const next = applyImport(form, comparison, comparison.selected);
    expect(next.guide).toEqual({ ...form.guide, before: ["Совет"] });
    expect(next.progress.guide).toBe("processed");
    expect(form.guide).not.toHaveProperty("before");
    const again = compareResponse(next, 2, base, message({ guide }));
    expect(again.selected).toEqual([]);
    expect(again.rows.find(row => row.path === "guide.before")?.kind).toBe("same");
  });

  it("группирует цикл и номер, учитывает вложенные замки и не затрагивает ручные причины пропусков", () => {
    const form = { ...data, locks: ["book.series.number", "book.edition.isbn"],
      omissions: [{ path: "book.description", reason: "other" as const, comment: "Решение", manual: true }] };
    const result = compareResponse(form, 1, passport, message({ book: { ...book,
      series: { name: "Цикл", type: null, number: 1 }, edition: { ...edition, isbn: "123" } },
      omissions: [{ path: "book.description", reason: "not_confirmed", comment: "Нет источника" }] }));
    expect(result.rows.filter(r => r.kind === "locked").map(r => r.path)).toEqual(expect.arrayContaining(["book.series", "book.edition", "omissions"]));
    const next = applyImport(form, result, result.selected);
    expect(next.book.series).toBeUndefined();
    expect(next.book.firstYear).toBe(1887);
    expect(next.omissions).toEqual(form.omissions);
    const confirmed = applyImport(form, result, ["book.series"]);
    expect(confirmed.book.series).toMatchObject({ name: "Цикл", number: 1 });
  });

  it("ошибка не мешает переносу независимых данных; чужой ответ и два объекта исключены", () => {
    const partial = options(2, { guide: { ...guide, before: ["1", "2", "3", "4"] } });
    expect(partial.selected).toEqual(["guide.short_hook"]);
    expect(partial.rows.some(r => r.kind === "invalid" && r.path === "guide.before")).toBe(true);
    const next = applyImport(data, partial, ["guide.before", ...partial.selected]);
    expect(next.guide).toEqual({ short_hook: guide.short_hook });
    expect(next.progress.guide).toBe("attention");
    for (const raw of [message({ id: "11", guide }), message({ book }), message({ guide }) + "{}", "Нет доступа"]) {
      const rejected = compareResponse(data, 2, base, raw);
      expect(rejected.selected).toEqual([]);
      expect(applyImport(data, rejected, ["guide.short_hook"])).toBe(data);
    }
  });

  it("не затирает вложенные поля пустыми ответами, не смешивает издания и не заменяет балл ДНК на null", () => {
    const form = { ...data, locks: [], book: { ...data.book, edition: { year: 1995, translators: ["Переводчик"] } } };
    const result = compareResponse(form, 1, passport, message({ book: { ...book, edition: { ...edition, isbn: "978" } } }));
    expect(applyImport(form, result, ["book.edition"]).book.edition).toMatchObject({ isbn: "978", year: 1995, translators: ["Переводчик"] });
    const mismatch = compareResponse(form, 1, { ...passport, isbn: "111" }, message({ book: { ...book, edition: { ...edition, isbn: "222" } } }));
    expect(mismatch.selected).not.toContain("book.edition");
    expect(applyImport(form, mismatch, ["book.edition"]).book.edition).toEqual(form.book.edition);
    const empty = { value: null, level: "insufficient", reason: "Нет данных", sources: [] };
    const dna = { analysis: null, storyFocus: empty, pace: empty, darkness: empty, scope: empty, complexity: empty, emotionalWeight: empty };
    const initial = { ...data, dna: { pace: { value: 42, reason: "Старая оценка" } } };
    const rating = compareResponse(initial, 3, { ...base, guide }, JSON.stringify({ id: "10", dna, alerts: [] }));
    expect(applyImport(initial, rating, ["dna.pace"]).dna?.pace).toEqual(initial.dna.pace);
  });

  it("держит ссылки рейтинга и проверок вместе с источниками, сохраняет материалы других шагов", () => {
    const source = { id: "s1", title: "Книга", url, date: "2026-10-01", status: "read", scope: "Карточка", fields: ["ratings"], note: "Проверено" };
    const ratings = [{ site: "ЛитРес", method: "visible", date: "2026-10-01", score: 4, scale: 5, count: 50, ref: "s1" }];
    const form = { ...data, sources: [{ step: "guide" as const, title: "Прежнее" }] };
    const result = compareResponse(form, 1, passport, message({ book: { ...book, ratings }, sources: [source] }));
    const next = applyImport(form, result, result.selected);
    expect(next.sources).toEqual([...form.sources, { ...source, step: "passport" }]);
    expect(next.book.ratings).toEqual(ratings);
    expect(applyImport(form, result, ["book.ratings"]).book.ratings).toBeUndefined();
    expect(compareResponse(next, 1, passport, message({ book: { ...book, ratings }, sources: [source] })).selected).toEqual([]);
  });

  it("отличает неприменимость от пустоты, проверяет источник цитаты и не раскрывает скрытое имя", () => {
    const input = { ...base, guide, usedFacts: [] };
    const skip = { path: "characters", reason: "not_applicable", comment: "Справочник" };
    const initial = { ...data, characters: [] };
    const response = (omissions: unknown[]) => compareResponse(initial, 6, input, JSON.stringify({ id: "10", characters: [], alerts: [], omissions }));
    expect(applyImport(initial, response([]), []).progress.characters).toBe("attention");
    expect(applyImport(initial, response([skip]), ["omissions"]).progress.characters).toBe("not_applicable");
    const quote = { title: "Цитата", text: "Фрагмент", icon: "format_quote", quoteKind: "work", sources: [{ title: "Сайт", url: "https://www.litres.ru/book/1" }] };
    const blocked = compareResponse(initial, 4, input, JSON.stringify({ id: "10", contextChain: [quote], alerts: [] }));
    expect(blocked.errors[0].path).toContain("sources[0].url");
    expect(blocked.selected).toEqual([]);
    const hero = { key: "a", name: "Пётр", originalName: null, aliases: ["Тайна"], privateAliases: ["Тайна"], role: "main", description: "Герой", traits: [], relations: [], quote: null, sources: [{ title: "Текст", url, scope: "Книга" }] };
    const privateName = compareResponse(initial, 6, input, JSON.stringify({ id: "10", characters: [hero], alerts: [] }));
    expect(privateName.errors[0].path).toBe("characters[0].aliases");
    expect(privateName.selected).toEqual([]);
  });
});
