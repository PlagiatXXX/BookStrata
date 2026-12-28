import { describe, expect, it } from "vitest";
import { issue, reportFor, reviewForm } from "./review.test-utils";
import { buildReviewSnapshot } from "./reviewSnapshot";
import { importReview, reviewOverview } from "./review";
import { applyCorrections, decide, confirmedRows } from "./reviewActions";
import { publicationChanges } from './publication';

function setup(rows: ReturnType<typeof issue>[], data = reviewForm()) {
  const snapshot = buildReviewSnapshot(10, data);
  const form = importReview({ ...data, reviews: [{ snapshot }] }, reportFor(snapshot, rows));
  return { form, items: reviewOverview(form, 10).issues };
}

describe("Решения проверяющего", () => {
  it('не запрещает правку описания из-за источника Goodreads у факта', () => {
    const data = reviewForm();
    data.contextChain = [{ title: 'Факт', icon: 'menu_book', text: 'История', sources: [{ title: 'Издание', url: 'https://goodreads.com/book/show/1' }] }];
    const { form, items } = setup([issue('book.description', 'Описание', 'Исправлено')], data);
    const result = applyCorrections(form, 10, [{ row: items[0] }]);
    expect(result.book.description).toBe('Исправлено');
    expect(result.contextChain).toEqual(data.contextChain);
  });
  it("отличает изученные источники паспорта от найденных и не дублирует подсказку при нескольких ссылках", () => {
    const data = reviewForm();
    data.sources!.push({ ...data.sources![0], id: "s2", status: "found", fields: [], scope: null });
    const path = "book.service.representation.refs";
    for (const refs of [["s2"], ["неизвестный"], [{ title: "Первый" }, { title: "Второй" }]]) {
      const { items } = setup([issue(path, [], refs)], data);
      expect(items[0].errors).toEqual([expect.stringMatching(/коды изученных источников из паспорта/i)]);
    }
    expect(setup([issue(path, [], ["s1"])], data).items[0].errors).toEqual([]);
  });

  it("объясняет, почему смена статуса на подтверждённый требует источника", () => {
    const { items } = setup([issue("book.service.restrictionsRU.status", "unverified", "confirmed")]);
    expect(items[0].errors).toEqual([expect.stringMatching(/для этого статуса.*источник/i)]);
  });

  it("показывает формат списка, даже если передан один правильный код строкой", () => {
    const { items } = setup([issue("book.service.restrictionsRU.refs", [], "s1")]);
    expect(items[0].errors).toEqual([expect.stringMatching(/спис(?:ок|ком).*\["s1"\]/i)]);
  });

  it("принимает исправление роли без изменения других старых ролей и привязок", () => {
    const data = reviewForm();
    data.characters = [
      { key: "75", characterId: 75, name: "Кейд", role: "protagonist", description: "Герой" },
      { key: "77", characterId: 77, name: "Крис", role: "antagonist", description: "Герой" },
    ];
    const { form, items } = setup([issue("characters[1].role", "antagonist", "main")], data);
    expect(items[0].errors).toEqual([]);
    const next = applyCorrections(form, 10, [{ row: items[0] }]);
    expect(next.characters).toEqual([data.characters[0], { ...data.characters[1], role: "main" }]);
  });

  it("не предлагает принять старую роль в качестве новой и не пропускает её через ручное решение", () => {
    const data = reviewForm();
    data.characters = [{ key: "75", name: "Кейд", role: "main", description: "Герой" }];
    const { form, items } = setup([issue("characters[0].role", "main", "protagonist")], data);
    expect(items[0].errors.join(" ")).toMatch(/Кейд.*роль/i);
    expect(() => applyCorrections(form, 10, [{ row: items[0], value: "minor" }])).toThrow(/Кейд.*роль/i);
  });

  it("не позволяет раскрыть служебный псевдоним с другим интервалом в исправлении №7", () => {
    const data = reviewForm();
    data.characters = [{ key: "75", name: "Иван", role: "main", description: "Герой", privateAliases: ["Зелёный  рыцарь"] }];
    const { form, items } = setup([issue("characters[0].aliases", [], ["Зелёный рыцарь"])], data);
    expect(() => applyCorrections(form, 10, [{ row: items[0] }])).toThrow(/Служебное имя/);
  });

  it('различает принятое предложение, собственную замену и последующую ручную правку по текущему значению', () => {
    const data = reviewForm();
    data.insights = { terms: [{ term: 'Сосна', definition: 'Лесное дерево' }] };
    const { form, items } = setup([issue('book.firstYear', 1910, 1900), issue('guide.howToRead', 'Вслух', 'Молча'),
      issue('insights.terms[0].definition', 'Лесное дерево', 'Хвойное дерево')], data);
    const next = applyCorrections(form, 10, [{ row: items[0] }, { row: items[1], value: 'Попеременно' }, { row: items[2] }]);
    next.book.firstYear = 1901;
    const changes = publicationChanges(next, reviewOverview(next, 10));
    expect(changes).toEqual(expect.arrayContaining([
      { path: 'book.firstYear', origin: 'Изменено после проверки', label: 'Год первой публикации' },
      { path: 'guide.howToRead', origin: 'Исправлено редактором', label: 'Как читать' },
      { path: 'insights.terms[0].definition', origin: 'Исправлено по результатам проверки', label: 'Сосна · Определение' },
    ]));
    next.guide!.howToRead = 'Позже';
    expect(publicationChanges(next, reviewOverview(next, 10)).find(item => item.path === 'guide.howToRead')?.origin).toBe('Изменено после проверки');
  });

  it('не приписывает проверяющей модели дальнейшие изменения других полей той же группы', () => {
    const { form, items } = setup([issue('book.series.number', 1, 2)]);
    const next = applyCorrections(form, 10, [{ row: items[0] }]);
    expect(publicationChanges(next, reviewOverview(next, 10))[0]).toMatchObject({ path: 'book.series', origin: 'Исправлено по результатам проверки' });
    next.book.series!.name = 'Другой цикл';
    expect(publicationChanges(next, reviewOverview(next, 10))[0].origin).toBe('Изменено после проверки');
  });

  it('готовит замену анализа для читателей только после принятия правки', () => {
    const data = reviewForm();
    data.dna = { analysis: 'Внутренняя заметка' };
    const { form, items } = setup([issue('dna.analysis', data.dna.analysis, 'Текст для страницы цикла.')], data);
    expect(form.dna?.analysisPublic).toBeUndefined();
    expect(applyCorrections(form, 10, [{ row: items[0] }]).dna)
      .toMatchObject({ analysis: 'Текст для страницы цикла.', analysisPublic: true });
  });

  it("перестановка терминов сохраняет контекст каждого термина", () => {
    const form = reviewForm();
    const terms = [{ term: "Сосна", definition: "Хвойное дерево" }, { term: "Роза", definition: "Садовый цветок" }];
    form.insights = { terms: terms.map((item, index) => ({ ...item, context: ["Лес", "Сад"][index] })) };
    const report = setup([issue("insights.terms", terms, [...terms].reverse())], form);
    const next = applyCorrections(report.form, 10, [{ row: report.items[0] }]);
    expect(next.insights?.terms?.map(item => item.context)).toEqual(["Сад", "Лес"]);
  });

  it("отложенное замечание не разрешает применять вторую половину связки", () => {
    const { form, items } = setup([issue("book.series.name", "Цикл", "Истории"), issue("book.series.number", 1, 2)]);
    const wait = decide(form, 10, items[1], "deferred");
    expect(() => applyCorrections(wait, 10, [{ row: items[0] }])).toThrow(/связан/i);
  });

  it("хранит независимые решения по замечаниям с одним путём и выбирает точное предложение", () => {
    const { form, items } = setup([issue("book.description", "Описание", "Первое"), issue("book.description", "Описание", "Второе", "suggestion")]);
    const next = decide(form, 10, items[0], "rejected", "Не подходит");
    const view = reviewOverview(next, 10);
    expect(view.issues[0].decision?.action).toBe("rejected");
    expect(view.issues[1].decision).toBeUndefined();
    const updated = applyCorrections(next, 10, [{ row: view.issues[1] }]);
    expect(updated.book.description).toBe("Второе");
    expect(updated.reviews![0].decisions).toHaveLength(2);
  });
  it("выбирает только подтверждённые ошибки, отдельно требует согласие на замок и удаление", () => {
    const { form, items } = setup([
      issue("book.edition.isbn", null, "123"), issue("book.firstYear", 1910, 1900), issue("book.tags", ["лес"], []),
      issue("guide.before", ["Совет"], ["Раз", "Два"], "suggestion"), issue("guide.short_hook", "Вопрос", "Подсказка", "disputed"),
      issue("guide.howToRead", "Вслух", null, "unconfirmed"),
    ]);
    expect(confirmedRows(items).map(row => row.path)).toEqual(["book.firstYear"]);
    expect(confirmedRows(items, "guide")).toEqual([]);
    expect(() => applyCorrections(form, 10, [{ row: items[0] }])).toThrow(/подтверд/i);
    expect(() => applyCorrections(form, 10, [{ row: items[2] }])).toThrow(/подтверд/i);
    const result = applyCorrections(form, 10, [{ row: items[0], confirm: true }, { row: items[2], confirm: true }]);
    expect(result.book.edition?.isbn).toBe("123");
    expect(result.book.tags).toEqual([]);
    expect(result.locks).toEqual(form.locks);
    expect(result.omissions?.some(o => o.path.endsWith("isbn"))).toBe(false);
    expect(form.book.tags).toEqual(["лес"]);
  });

  it("принимает независимую правку, блокирует четвёртую подсказку и разрешает исправить её вручную", () => {
    const { form, items } = setup([issue("guide.before", ["Совет"], ["1", "2", "3", "4"]), issue("guide.howToRead", "Вслух", "По ролям")]);
    expect(() => applyCorrections(form, 10, [{ row: items[0] }])).toThrow(/3/);
    const next = applyCorrections(form, 10, [{ row: items[1] }]);
    expect(next.guide?.howToRead).toBe("По ролям");
    expect(() => applyCorrections(next, 10, [{ row: items[0], value: 42 }])).toThrow();
    const edited = applyCorrections(next, 10, [{ row: items[0], value: ["1", "2", "3"] }]);
    expect(edited.guide?.before).toHaveLength(3);
    expect(edited.reviews?.[0].decisions?.map(d => d.action)).toEqual(["accepted", "edited"]);
    expect(edited.reviews?.[0].report).toEqual(form.reviews?.[0].report);
  });

  it("откладывает решение, требует причину отклонения и не меняет карточку", () => {
    const { form, items } = setup([issue("guide.before", ["Совет"], null, "unchecked")]);
    const waiting = decide(form, 10, items[0], "deferred");
    expect(waiting.progress.review).toBe("attention");
    expect(() => decide(waiting, 10, items[0], "rejected", " ")).toThrow(/причин/i);
    const done = decide(waiting, 10, items[0], "rejected", "Сверено по скану");
    expect(done.reviews?.[0].decisions).toEqual([{ path: "guide.before", action: "rejected", comment: "Сверено по скану" }]);
    expect(done.guide).toEqual(form.guide);
  });

  it("применяет связанный цикл целиком и блокирует всю группу с недопустимым номером", () => {
    const pair = (number: number) => setup([issue("book.series.name", "Цикл", "Истории"), issue("book.series.number", 1, number), issue("book.firstYear", 1910, 1901)]);
    const bad = pair(-1);
    expect(confirmedRows(bad.items).map(row => row.path)).toEqual(["book.firstYear"]);
    expect(() => applyCorrections(bad.form, 10, [{ row: bad.items[0] }])).toThrow(/связан/i);
    const good = pair(2);
    expect(() => applyCorrections(good.form, 10, [{ row: good.items[0] }])).toThrow(/связан/i);
    const result = applyCorrections(good.form, 10, good.items.slice(0, 2).map(row => ({ row })));
    expect(result.book.series).toMatchObject({ name: "Истории", number: 2, id: null });
  });

  it("отклоняет устаревшее предложение, даже если его успели выбрать, и неверный путь из отчёта", () => {
    const { form, items } = setup([issue("book.description", "Описание", "Сюжет"), issue("book.slug", null, "changed")]);
    form.book.description = "Мой вариант";
    expect(() => applyCorrections(form, 10, [{ row: items[0] }])).toThrow(/устарел/i);
    expect(() => applyCorrections(form, 10, [{ row: items[1], value: "slug" }])).toThrow();
    expect(form.book.slug).toBeUndefined();
  });

  it("не теряет служебные поля, проверяет общие ограничения и исключает подмену раздела", () => {
    const { form, items } = setup([issue("book.series.number", 1, 2), issue("guide.before", ["Совет"], ["Один"])]);
    const next = applyCorrections(form, 10, items.map(row => ({ row })));
    expect(next.book.series?.id).toBe(12);
    expect(next.book.authorId).toBe(19);
    expect(() => applyCorrections(form, 10, [{ row: items[1], value: { notes: [] } }])).toThrow();
  });
});
