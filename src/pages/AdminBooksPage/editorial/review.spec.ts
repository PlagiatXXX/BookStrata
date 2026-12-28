import { describe, expect, it } from "vitest";
import { validateInput } from "../../../../shared/editorial/validate";
import { editorialDraftBodySchema } from "../../../../backend/src/modules/admin-books/editorialDraft.schema";
import { reviewSaveError } from "../../../../backend/src/shared/editorial/overview";
import { fact, factReport, issue, reportFor, reviewForm } from "./review.test-utils";
import { applyCorrections } from "./reviewActions";
import { buildReviewSnapshot, reviewPrompt } from "./reviewSnapshot";
import { importReview, reviewChanges, reviewOverview } from "./review";

describe("Независимая проверка", () => {
  it("сохраняет снимок с исходной ролью, но при принятии исправления не разрешает вводить другую старую роль", () => {
    const form = reviewForm();
    form.characters = [{ key: "75", characterId: 75, name: "Кейд", role: "protagonist", description: "Герой" }];
    const snapshot = buildReviewSnapshot(10, form);
    const saved = { ...form, reviews: [{ snapshot }] };
    expect(editorialDraftBodySchema.safeParse({ expectedVersion: 4, payload: saved }).success).toBe(true);
    expect(reviewPrompt(snapshot)).toMatch(/characters\[i\]\.role.*main.*supporting/);
    const checked = importReview(saved, reportFor(snapshot, [issue("book.firstYear", 1910, 1900)]));
    const next = applyCorrections(checked, 10, [{ row: reviewOverview(checked, 10).issues[0] }]);
    expect(reviewSaveError(next, saved, 10)).toBeUndefined();
    next.characters![0].role = "minor";
    expect(reviewSaveError(next, saved, 10)).toMatchObject({ section: "characters", message: expect.stringMatching(/Кейд.*роль/i) });
  });

  it("возвращает для истории решений исправленный факт отдельно от активных замечаний до его перепроверки", () => {
    const form = { ...reviewForm(), contextChain: [fact(1)] };
    const snapshot = buildReviewSnapshot(10, form);
    const corrected = { ...fact(1), text: "Уточнение", sources: [{ title: "Архив", url: "https://example.org/work" }] };
    const report = factReport(snapshot, [], [issue("contextChain[0]", fact(1), corrected)]);
    const saved = importReview({ ...form, reviews: [{ snapshot }] }, report);
    const applied = applyCorrections(saved, 10, [{ row: reviewOverview(saved, 10).issues[0] }]);
    const view = reviewOverview(structuredClone(applied), 10);
    expect(view.issues).toEqual([]);
    expect(view.facts[0]).toMatchObject({ verified: true, issues: [] });
    expect(view.correctedFacts).toMatchObject([{ path: "contextChain[0]", decision: { action: "accepted" } }]);
    const next = buildReviewSnapshot(10, applied, ["contextChain[0]"]);
    const repeated = importReview({ ...applied, reviews: [...applied.reviews!, { snapshot: next }] }, factReport(next, next.focus));
    expect(reviewOverview(repeated, 10).correctedFacts).toEqual([]);
  });

  it("№7 отличает важные предупреждения от справочных сообщений в alerts", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    expect(rules).toMatch(/alerts[^\n]*Важно:[^\n]*Справка:/);
  });

  it("№7 отделяет коды источников паспорта от ссылок в обосновании проверяющего", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    expect(rules).toMatch(/book\.service\.representation\.refs.*book\.service\.restrictionsRU\.refs.*строковые id.*card\[0\]\.sources.*status="read"/);
    expect(rules).toMatch(/issues\[\]\.sources.*proposed=null/);
  });

  it("№7 разделяет допустимые замены служебных статусов и явно запрещает unverified для репрезентации", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    expect(rules).toMatch(/book\.service\.representation\.status[^\n]*unknown[^\n]*confirmed[^\n]*absent/);
    expect(rules).toMatch(/book\.service\.restrictionsRU\.status[^\n]*unverified[^\n]*not_found[^\n]*possible[^\n]*confirmed/);
    expect(rules).toMatch(/не (?:ставь|используй) unverified[^\n]*representation/i);
  });

  it("№7 требует сохранить выразительность заголовка и конкретику при исправлении факта", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    expect(rules).toMatch(/сохрани[^\n]*выразительн[^\n]*заголовк[^\n]*конкретик/i);
    expect(rules).toMatch(/2–5 слов, до 35 знаков/);
  });

  it("№7 показывает точные пути к названию и определению термина и отличает их от других заголовков", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    for (const path of ["insights.terms[0].term", "insights.terms[0].definition", "insights.frameworks[0].name",
      "insights.practices[0].title", "dna.pace.reason"]) {
      expect(rules).toContain(path);
    }
  });

  it("сохраняет три проверенных названия терминов под ключом term, не меняя определения и замечания", () => {
    const form = reviewForm();
    form.insights = { terms: ["Ночь дьявола", "Всадники", "Тандер-Бэй"].map(term => ({ term, definition: "Исходное определение" })) };
    const snapshot = buildReviewSnapshot(10, form);
    const note = issue("insights.terms[0].definition", "Исходное определение", "Уточнённое определение", "suggestion");
    const report = JSON.parse(reportFor(snapshot, [note]));
    report.review[4].checked = ["insights.terms[0].title", "insights.terms[1].title", "insights.terms[1].definition",
      "insights.terms[2].title", "insights.terms[2].definition"];
    const checked = ["insights.terms[0].term", "insights.terms[1].term", "insights.terms[1].definition",
      "insights.terms[2].term", "insights.terms[2].definition"];
    const saved = importReview({ ...form, reviews: [{ snapshot }] }, JSON.stringify(report));
    expect(saved.reviews![0].report).toEqual({ ...report, review: report.review.map((row: { section: string }) =>
      row.section === "insights" ? { ...row, checked } : row) });
    expect(saved.insights).toEqual(form.insights);
    expect(editorialDraftBodySchema.safeParse({ expectedVersion: 4, payload: saved }).success).toBe(true);
    expect(reviewOverview(saved, 10).sections.find(s => s.root === "insights")?.checked).toEqual(checked);
  });

  it("№7 требует проверку каждой истории по индексу, цельную замену со ссылкой и не требует минимум", () => {
    const [rules] = reviewPrompt(buildReviewSnapshot(10, reviewForm())).split("\nВход:\n");
    expect(rules).toMatch(/movie[^\n]*экранизаци[^\n]*theater_comedy[^\n]*постановк/i);
    expect(rules).toMatch(/flag[^\n]*достижени[^\n]*книги/i);
    expect(rules).toMatch(/checked[^\n]*contextChain\[0\]/);
    expect(rules).toMatch(/proposed[^\n]*целиком[^\n]*sources/);
    expect(rules).toMatch(/unconfirmed[^\n]*proposed=null/);
    expect(rules).toMatch(/пуст[^\n]*contextChain[^\n]*na/i);
  });

  it('при перепроверке сведений из заметок запрашивает весь паспорт по допустимому пути', () => {
    const data = reviewForm();
    data.book.alternateTitles = ['Другое название'];
    const snapshot = buildReviewSnapshot(10, data, ['book.alternateTitles', 'book.unofficialTitle']);
    expect(snapshot.focus).toEqual(['book']);
    expect(validateInput(7, snapshot)).toEqual([]);
  });
  it("отмечает изменение источника оценки даже без явного fields рейтинга", () => {
    const data = reviewForm();
    data.book.ratings = [{ site: "ЛитРес", score: 4, scale: 5, count: 123, method: "visible", date: "2026-10-10", ref: "s1" }];
    const snapshot = buildReviewSnapshot(10, data);
    data.sources![0].url = "https://example.org/changed";
    expect(reviewChanges(snapshot, buildReviewSnapshot(10, data)).paths).toContain("book.ratings[0]");
  });

  it("не выдаёт точечную сверку за полную после смены произведения", () => {
    const data = reviewForm();
    const first = buildReviewSnapshot(10, data);
    const checked = importReview({ ...data, reviews: [{ snapshot: first }] }, reportFor(first));
    checked.book.title = "Новый рассказ";
    const snapshot = buildReviewSnapshot(10, checked, ["guide"]);
    const next = importReview({ ...checked, reviews: [...checked.reviews!, { snapshot }] }, reportFor(snapshot));
    expect(reviewOverview(next, 10).changes.full).toBe(true);
    expect(next.progress.review).toBe("attention");
  });
  it("сохраняет свежий результат точечной перепроверки, пока поле снова не отредактировано", () => {
    const data = reviewForm();
    const first = buildReviewSnapshot(10, data);
    const checked = importReview({ ...data, reviews: [{ snapshot: first }] }, reportFor(first));
    checked.guide!.short_hook = "Другая фраза";
    const snapshot = buildReviewSnapshot(10, checked, ["guide.short_hook"]);
    const next = importReview({ ...checked, reviews: [...checked.reviews!, { snapshot }] }, reportFor(snapshot));
    expect(reviewOverview(next, 10).changes.paths).toEqual([]);
    next.guide!.short_hook = "Вопрос";
    expect(reviewOverview(next, 10).changes.paths).toContain("guide.short_hook");
  });
  it("выборочная сверка одного поля раздела не снимает другие замечания и отметки об изменениях", () => {
    const form = reviewForm();
    const first = buildReviewSnapshot(10, form);
    const checked = importReview({ ...form, reviews: [{ snapshot: first }] }, reportFor(first, [issue("guide.before", ["Совет"], ["Новое"])]));
    checked.guide!.howToRead = "Медленно";
    const snapshot = buildReviewSnapshot(10, checked, ["guide"]);
    const reply = reportFor({ ...snapshot, focus: ["guide.short_hook"] });
    const updated = importReview({ ...checked, reviews: [...checked.reviews!, { snapshot }] }, reply);
    const view = reviewOverview(updated, 10);
    expect(view.issues.map(item => item.path)).toEqual(["guide.before"]);
    expect(view.changes.paths).toContain("guide.howToRead");
    expect(updated.progress.review).toBe("attention");
  });

  it("изменение названия цикла обновляет статус номера, смена источника — только его оценку", () => {
    const data = reviewForm();
    const source = data.sources![0];
    data.sources!.push({ ...source, id: "s2", url: "https://example.org/another" });
    const rating = { site: "ЛитРес", score: 4, scale: 5, count: 123, method: "visible", date: "2026-10-10", ref: "s1" };
    data.book.ratings = [rating, { ...rating, site: "LiveLib" }];
    const snapshot = buildReviewSnapshot(10, data);
    const form = importReview({ ...data, reviews: [{ snapshot }] }, reportFor(snapshot, [
      issue("book.series.number", 1, 2), issue("book.ratings[0].score", 4, 3), issue("book.ratings[1].score", 4, 3),
    ]));
    form.book.series!.name = "Новая серия";
    form.book.ratings![0].ref = "s2";
    expect(reviewOverview(form, 10).issues.map(row => row.stale)).toEqual([true, true, false]);
  });
  it("собирает отдельный снимок шести ответов из текущей формы без данных каталога и прежних проверок", () => {
    const form = reviewForm();
    const snapshot = buildReviewSnapshot(10, form);
    expect(validateInput(7, snapshot)).toEqual([]);
    expect(snapshot.revision).not.toEqual(buildReviewSnapshot(10, form).revision);
    expect(snapshot.card).toHaveLength(6);
    expect(snapshot.card[0]).toMatchObject({ id: "10", book: { title: "Рассказ", firstYear: 1910 }, sources: [{ id: "s1" }] });
    expect(snapshot.card[1]).toMatchObject({ guide: { before: ["Совет"] } });
    expect(snapshot.notes).toEqual(expect.arrayContaining(["Проверить перевод", "Иван — John", expect.stringContaining("Отсутствует на сайте")]));
    expect(JSON.stringify(snapshot)).not.toMatch(/Устарело|authorId|characterId|uploads|locks|reviews/);
    form.guide!.before!.push("После копирования");
    expect(JSON.stringify(snapshot)).not.toContain("После копирования");
    const [rules, json] = reviewPrompt(snapshot).split("\nВход:\n");
    expect(rules).toMatch(/веб-поиск/);
    expect(rules).toContain("guide.before");
    expect(rules).toContain("только в alerts");
    expect(rules).not.toContain("Предложи замену всей оси с value=null");
    expect(rules).toContain("Preliminary — допустимая редакционная оценка");
    expect(JSON.parse(json)).toEqual(snapshot);
  });

  it("№7: сохраняет голос редактора, но проверяет фактические детали образных фраз", () => {
    const snapshot = buildReviewSnapshot(10, reviewForm());
    const [rules] = reviewPrompt(snapshot).split("\nВход:\n");
    expect(rules).toMatch(/не меняй авторский стиль/i);
    expect(rules).toMatch(/образн[^\n]*проверь[^\n]*факт/i);
    expect(rules).toMatch(/guide\.likes[^\n]*guide\.friction[^\n]*reason[^\n]*читател/i);
  });

  it("извлекает тот же отчёт №7, что прошёл проверку, и объясняет обрыв без пустого префикса пути", () => {
    const form = reviewForm();
    const snapshot = buildReviewSnapshot(10, form);
    const sent = { ...form, reviews: [{ snapshot }] };
    const report = reportFor(snapshot);
    const wrap = (text: string) => `Проверка:\n\`\`\`json\n${text}\n\`\`\`\nГотово.`;
    expect(importReview(sent, wrap(report)).reviews?.[0].report).toEqual(JSON.parse(report));
    expect(() => importReview(sent, wrap(reportFor({ ...snapshot, revision: "старая" })))).toThrow(/верси|сним/i);
    expect(() => importReview(sent, '{"review": [')).toThrow(/^Ответ обрывается.*массив.*review/i);
  });

  it("сохраняет отчёт без изменения книги, отклоняет другую версию, неполное покрытие и повтор", () => {
    const form = reviewForm();
    const snapshot = buildReviewSnapshot(10, form);
    const sent = { ...form, reviews: [{ snapshot }] };
    const raw = reportFor(snapshot, [issue("guide.before", ["Совет"], ["1", "2", "3", "4"])]);
    expect(() => importReview(sent, reportFor({ ...snapshot, revision: "old" }))).toThrow(/верси|сним/i);
    expect(() => importReview(sent, reportFor({ ...snapshot, id: "11" }))).toThrow(/книг/i);
    expect(() => importReview(sent, reportFor({ ...snapshot, focus: ["guide"] }))).toThrow(/раздел/);
    const next = importReview(sent, raw);
    expect(next.book).toEqual(form.book);
    expect(next.guide).toEqual(form.guide);
    expect(next.reviews?.[0].report).toEqual(JSON.parse(raw));
    expect(next.reviews?.[0].decisions).toEqual([]);
    expect(() => importReview(next, raw)).toThrow(/уже/);
    expect(editorialDraftBodySchema.safeParse({ expectedVersion: 4, payload: next }).success).toBe(true);
    expect(reviewOverview(next, 10).issues[0].errors.join()).toMatch(/3/);
  });

  it("учитывает зависимости перевода, источников и описания, смену картинки пропускает", () => {
    const form = reviewForm();
    const snapshot = buildReviewSnapshot(10, form);
    form.cover.coverImageUrl = "/uploads/new.jpg";
    const changes = () => reviewChanges(snapshot, buildReviewSnapshot(10, form));
    expect(changes()).toEqual({ full: false, paths: [] });
    form.sources![0].url = "https://example.org/new";
    expect(changes().paths).toContain("book.description");
    form.book.description = "Новые сведения";
    expect(changes().paths).toContain("guide");
    form.book.edition!.translators = ["Другой переводчик"];
    expect(changes().paths).toContain("dna.complexity");
    form.book.authors = ["Другой автор"];
    expect(changes().full).toBe(true);
    form.book.authors = ["Автор"];
    form.book.title = "Другая книга";
    expect(changes().full).toBe(true);
  });

  it("обновляет только запрошенные поля и сохраняет незатронутые выводы и историю", () => {
    const form = reviewForm();
    const snapshot = buildReviewSnapshot(10, form);
    const first = importReview({ ...form, reviews: [{ snapshot }] }, reportFor(snapshot, [
      issue("guide.howToRead", "Вслух", "Медленно"), issue("guide.short_hook", "Вопрос", "Начало"),
    ]));
    first.guide = { ...first.guide, howToRead: "По главам" };
    expect(reviewOverview(first, 10).issues.map(row => row.stale)).toEqual([true, false]);
    const partial = buildReviewSnapshot(10, first, ["guide.howToRead"]);
    const next = importReview({ ...first, reviews: [...first.reviews!, { snapshot: partial }] }, reportFor(partial));
    const view = reviewOverview(next, 10);
    expect(view.issues.map(row => row.path)).toEqual(["guide.short_hook"]);
    expect(view.changes.paths).not.toContain("guide.howToRead");
    expect(next.reviews).toHaveLength(2);
    expect(next.reviews?.[0]).toEqual(first.reviews?.[0]);
  });
});
