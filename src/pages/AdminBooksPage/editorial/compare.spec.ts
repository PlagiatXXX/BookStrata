import { describe, expect, it } from "vitest";
import { buildInput } from "./buildInput";
import { draftFixture } from "./fixtures.test-utils";
import { applyImport, compareResponse, recheckedSelection, undoImport, type ImportStep } from "./compare";
import { buildReviewSnapshot } from "./reviewSnapshot";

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

describe("Отбор терминов и вопросов в ответе №5", () => {
  const terms = [
    { term: "Столяр", definition: "Мастер, который делает вещи из дерева." },
    { term: "Манеж", definition: "Круглая площадка для выступлений в цирке." },
    { term: "Антре", definition: "Короткий комический номер клоунов." },
  ];
  const questions = ["Почему Каштанка идёт за незнакомцем?", "Что для Каштанки означает быть дома?"];
  const insights = { terms, questions, frameworks: [], practices: [], evidence: null };
  const source = { title: "Рассказ Чехова", url, scope: "Сцены в цирке" };
  const alerts = ["Важно: Сверить термины с изданием."];
  const compare = (form = data, block = insights) => compareResponse(form, 5, buildInput(5, 10, form),
    message({ insights: block, sources: [source], alerts }));

  it("собирает только выбранные пункты в порядке ответа и отменяет их вместе со служебными данными", () => {
    const result = compare();
    expect(result.errors).toEqual([]);
    expect(result.selected).toEqual(expect.arrayContaining([
      "insights.terms[0]", "insights.terms[1]", "insights.terms[2]", "insights.questions[0]", "insights.questions[1]",
    ]));
    const after = applyImport(data, result, ["insights.terms[2]", "insights.questions[1]", "insights.terms[0]", "sources", "alerts"]);
    expect(after.insights).toMatchObject({ terms: [terms[0], terms[2]], questions: [questions[1]] });
    expect(after.sources).toEqual([{ ...source, step: "insights" }]);
    expect(after.alerts?.insights).toEqual(alerts);
    expect(undoImport(data, after, after)).toEqual(data);
  });

  it("согласие заменить термины не разрешает перезаписать защищённые вопросы", () => {
    const old = { terms: [terms[0]], questions: [questions[0]] };
    const form = { ...data, insights: old, locks: ["insights.questions[0]"] };
    const result = compare(form);
    const items = ["insights.terms[1]", "insights.questions[1]"];
    expect(applyImport(form, result, items).insights).toEqual(old);
    const after = applyImport(form, result, ["insights.terms", ...items]);
    expect(after.insights).toEqual({ terms: [terms[1]], questions: old.questions });
    expect(after.locks).toEqual(form.locks);
  });

  it("не очищает прежние списки при снятии всех галочек после согласия на замену", () => {
    const form = { ...data, insights: { terms: [terms[1]], questions: [questions[0]] } };
    const after = applyImport(form, compare(form), ["insights.terms", "insights.questions", "alerts"]);
    expect(after.alerts?.insights).toEqual(alerts);
    expect(after.insights).toEqual(form.insights);
  });

  it("при исправлении вопроса сохраняет снятые галочки у другого вопроса и термина", () => {
    const result = compare();
    const selected = result.selected.filter(path => path !== "insights.terms[1]" && path !== "insights.questions[0]");
    const revised = [questions[0], "Чем дом столяра отличается для Каштанки от дома незнакомца?"];
    const next = compare(data, { ...insights, questions: revised });
    const choices = recheckedSelection(next, { result, selected });
    expect(applyImport(data, next, choices).insights).toMatchObject({ terms: [terms[0], terms[2]], questions: [revised[1]] });
  });

  it("переносит локальный контекст и закрепления вместе с термином, а не по номеру строки", () => {
    const retained = { ...terms[1], context: "Первое выступление" };
    const form = { ...data, insights: { terms: [terms[0], retained] },
      locks: ["book.title", "insights.terms[0].definition", "insights.terms[1].context"] };
    const result = compare(form);
    expect(result.rows.find(row => row.path === "insights.terms")?.kind).toBe("locked");
    const after = applyImport(form, result, ["insights.terms", "insights.terms[1]", "insights.terms[2]"]);
    expect(after.insights?.terms).toEqual([retained, terms[2]]);
    expect(after.locks).toEqual(["book.title", "insights.terms[0].context"]);
    const edited = { ...after, insights: { terms: [{ ...retained, context: "Другая глава" }] } };
    const undone = undoImport(form, after, edited);
    expect(undone.insights).toEqual(edited.insights);
    expect(undone.locks).toEqual(edited.locks);
    const otherLock = { ...after, locks: [...after.locks!, "book.genre"] };
    expect(undoImport(form, after, otherLock).locks).toEqual([...form.locks, "book.genre"]);
  });

  it("не заполняет ручной пропуск без согласия и сбрасывает согласие при новой сверке", () => {
    const form = { ...data, omissions: [{ path: "insights.questions", reason: "editor_hidden" as const, manual: true }] };
    const result = compare(form);
    expect(result.rows.find(row => row.path === "insights.questions")?.kind).toBe("locked");
    const selected = ["insights.questions", "insights.questions[1]"];
    const fresh = recheckedSelection(compare(form), { result, selected });
    expect(fresh).not.toContain("insights.questions");
    expect(applyImport(form, result, fresh).omissions).toEqual(form.omissions);
    const after = applyImport(form, result, selected);
    expect(after.insights?.questions).toEqual([questions[1]]);
    expect(after.omissions).toEqual([]);
  });

  it("отклоняет устаревший выбор, если термин закрепили после сравнения", () => {
    const result = compare();
    const form = { ...data, locks: ["insights.terms"] };
    expect(applyImport(form, result, result.selected)).toBe(form);
  });

  it("сопоставляет контекст и закрепление с оставленным термином при дублях в ответе", () => {
    const retained = { ...terms[1], context: "Первая репетиция" };
    const form = { ...data, insights: { terms: [retained] }, locks: ["insights.terms[0].context"] };
    const result = compare(form, { ...insights, terms: [{ ...terms[1], definition: "Другое значение слова." }, terms[1]] });
    const after = applyImport(form, result, ["insights.terms", "insights.terms[1]"]);
    expect(after.insights?.terms).toEqual([retained]);
    expect(after.locks).toEqual(form.locks);
  });

  it("не заполняет намеренно пропущенный подход автоматически", () => {
    const form = { ...data, omissions: [{ path: "insights.frameworks", reason: "editor_hidden" as const, manual: true }] };
    const framework = { name: "Цикл", editorialName: false, essence: "Повторная проверка результата.", ordered: false, steps: [], useCase: null };
    const result = compareResponse(form, 5, buildInput(5, 10, form), message({ insights: { ...insights, frameworks: [framework] } }));
    expect(result.errors).toEqual([]);
    expect(result.rows.find(row => row.path === "insights.frameworks")?.kind).toBe("locked");
    const after = applyImport(form, result, result.selected);
    expect(after.omissions).toEqual(form.omissions);
    expect(after.insights?.frameworks).toBeUndefined();
    expect(applyImport(form, result, ["insights.frameworks"]).insights?.frameworks).toEqual([framework]);
  });

  it("не восстанавливает статус проверки, если после отмены остался изменённый термин", () => {
    const form = { ...data, progress: { ...data.progress, review: "processed" as const } };
    const result = compare(form);
    const after = applyImport(form, result, result.selected);
    const edited = { ...after, insights: { ...after.insights, terms: [terms[2]] } };
    const undone = undoImport(form, after, edited);
    expect(undone.insights?.terms).toEqual([terms[2]]);
    expect(undone.progress.review).toBe("attention");
    expect(undoImport(form, after, after).progress.review).toBe("processed");
  });
});

describe("Выбор персонажей №6", () => {
  const hero = { originalName: null, aliases: [], privateAliases: [] as string[], role: "main", description: "Героиня романа.", traits: [], quote: null };
  const characters = [
    { ...hero, key: "c1", name: "Рика", relations: [{ to: "c7", label: "одноклассник" }, { to: "c2", label: "знаком с детства" }] },
    { ...hero, key: "c7", name: "Ной", role: "supporting", relations: [{ to: "c1", label: "одноклассница" }] },
    { ...hero, key: "c2", name: "Майкл", description: "Друг детства Рики.", relations: [{ to: "c1", label: "знакома с детства" }] },
  ];
  const omission = (path: string) => ({ path, reason: "not_confirmed" as const, comment: "Реплика не найдена" });
  const raw = JSON.stringify({ id: "10", alerts: [], characters, omissions: [omission("characters.1.quote"), omission("characters.2.quote")] });
  const emptyForm: typeof data = { ...data, characters: [] };
  const compare = (form = emptyForm, text = raw) => compareResponse(form, 6, buildInput(6, 10, form), text);
  const picked = ["characters[2]", "characters[0]", "omissions"];

  it.each(["protagonist", "antagonist", "minor"])("отклоняет устаревшую роль %s в новом ответе №6", role => {
    const incoming = [{ ...characters[0], role }, ...characters.slice(1)];
    const result = compare(emptyForm, JSON.stringify({ id: "10", alerts: [], characters: incoming }));
    expect(result.errors.map(error => error.path)).toContain("characters[0].role");
    expect(applyImport(emptyForm, result, ["characters", "characters[0]"]).characters).toEqual([]);
  });

  it("не переносит закрепление на нового героя с кодом отсутствующего персонажа", () => {
    const form = { ...emptyForm, locks: ["characters[0].description"], characters: [
      { ...hero, key: "c1", name: "Анна", description: "Знакомая Бориса.", relations: [] },
      { ...hero, key: "c2", name: "Борис", characterId: 2, relations: [] },
    ] };
    const result = compare(form, JSON.stringify({ id: "10", alerts: [], characters: [
      { ...hero, key: "c1", name: "Вера", relations: [] }, { ...hero, key: "c3", name: "Борис", relations: [] },
    ] }));
    expect(result.errors).toContainEqual({ path: "characters", message: expect.stringContaining("Анна") });
    const after = applyImport(form, result, ["characters", "characters[0]", "characters[1]"]);
    expect(after.characters).toEqual(form.characters);
    expect(after.locks).toEqual(form.locks);
  });

  it("не наследует код и пояснение удалённого героя, но сохраняет связи с новым", () => {
    const form = { ...emptyForm, characters: [{ key: "c1", name: "Анна" }],
      omissions: [omission("characters[0].quote")] };
    const result = compare(form, JSON.stringify({ id: "10", alerts: [], characters }));
    expect(result.errors).toEqual([]);
    const after = applyImport(form, result, ["characters", "characters[0]", "characters[1]", "characters[2]"]);
    const [rika, noah] = after.characters!;
    expect(rika.key).not.toBe("c1");
    expect(noah.relations?.[0].to).toBe(rika.key);
    expect(after.omissions).toEqual([]);
  });

  it("не пропускает служебное имя с лишними пробелами при восстановлении имени из черновика", () => {
    const form = { ...emptyForm, characters: [{ key: "75", name: "Иван Петров", characterId: 75 }] };
    const incoming = [{ ...hero, key: "c1", name: "Иван  Петров", privateAliases: ["Иван  Петров"], relations: [] }];
    const result = compare(form, JSON.stringify({ id: "10", alerts: [], characters: incoming }));
    expect(result.errors).toContainEqual({ path: "characters[0].aliases", message: expect.stringMatching(/Служебное имя/) });
    expect(applyImport(form, result, ["characters", "characters[0]"]).characters).toEqual(form.characters);
  });

  it("после смены порядка и кодов переносит привязки по полному имени и перенаправляет связи в обе стороны", () => {
    const form = { ...emptyForm, characters: [
      { key: "75", name: "Майкл", characterId: 75, universeSlug: "cycle", privateAliases: ["Тайное имя"] },
      { key: "81", name: "Рика", characterId: 81, universeSlug: "cycle" },
    ] };
    const incoming = [characters[0], characters[1], { ...characters[2], name: " МАЙКЛ ", privateAliases: ["Другое имя"] }];
    const result = compare(form, JSON.stringify({ ...JSON.parse(raw), characters: incoming }));
    expect(result.errors).toEqual([]);
    expect(result.rows.find(row => row.path === "characters")?.kind).toBe("conflict");
    expect(applyImport(form, result, result.selected).characters).toEqual(form.characters);
    const selected = ["characters", "characters[0]", "characters[1]", "characters[2]", "omissions"];
    const after = applyImport(form, result, selected);
    expect(after.characters).toMatchObject([
      { key: "81", name: "Рика", characterId: 81, universeSlug: "cycle", relations: [{ to: "c7" }, { to: "75" }] },
      { key: "c7", name: "Ной", relations: [{ to: "81" }] },
      { key: "75", name: "Майкл", characterId: 75, universeSlug: "cycle", privateAliases: ["Тайное имя", "Другое имя"], relations: [{ to: "81" }] },
    ]);
    expect(after.characters?.[1]?.characterId).toBeUndefined();
    expect(after.omissions).toEqual([omission("characters[1].quote"), omission("characters[2].quote")]);
    expect(undoImport(form, after, after)).toEqual(form);
  });

  it("разрешает перестановку кодов и не отдаёт новому герою занятый код", () => {
    const form = { ...emptyForm, characters: [
      { key: "c2", name: "Рика", characterId: 75 }, { key: "c7", name: "Майкл", characterId: 76 },
    ] };
    const result = compare(form);
    expect(result.errors).toEqual([]);
    const after = applyImport(form, result, ["characters", "characters[0]", "characters[1]", "characters[2]"]);
    const [rika, noah, michael] = after.characters!;
    expect(new Set(after.characters?.map(item => item.key)).size).toBe(3);
    expect(noah.key).toBeTruthy();
    expect(rika).toMatchObject({ key: "c2", characterId: 75, relations: [{ to: noah.key }, { to: "c7" }] });
    expect(michael).toMatchObject({ key: "c7", characterId: 76, relations: [{ to: "c2" }] });
    expect(noah.relations?.[0].to).toBe("c2");
    expect(noah.characterId).toBeUndefined();
  });

  it("не угадывает привязки при совпадении имён нескольких героев в черновике или ответе", () => {
    const saved = { key: "c1", name: "Рика", characterId: 75 };
    const twin = { ...saved, key: "76", characterId: 76 };
    const duplicate = { ...characters[1], name: "РИКА" };
    for (const [current, incoming] of [
      [[saved, twin], characters], [[saved], [characters[0], duplicate, characters[2]]],
    ] as const) {
      const form = { ...emptyForm, characters: [...current] };
      const result = compare(form, JSON.stringify({ id: "10", alerts: [], characters: incoming }));
      expect(result.errors).toContainEqual({ path: "characters", message: expect.stringMatching(/неоднозначно|уточните.*имена/i) });
      expect(applyImport(form, result, ["characters", "characters[0]", "characters[1]"]).characters).toEqual(form.characters);
    }
  });

  it("оставляет порядок и ключи, убирает связи с исключённым героем, перемещает причины пропусков", () => {
    const result = compare();
    expect(result.errors).toEqual([]);
    expect(result.selected).toEqual(expect.arrayContaining(["characters[0]", "characters[1]", "characters[2]"]));
    const after = applyImport(emptyForm, result, picked);
    expect(after.characters).toEqual([{ ...characters[0], relations: [characters[0].relations[1]] }, characters[2]]);
    expect(after.omissions).toEqual([omission("characters[1].quote")]);
    const all = applyImport(emptyForm, result, result.selected);
    expect(all.characters).toEqual(characters);
    expect(all.omissions).toEqual([omission("characters[1].quote"), omission("characters[2].quote")]);
    expect(undoImport(emptyForm, after, after)).toEqual(emptyForm);
  });

  it("не привязывает пропуски к прежним героям без подтверждения замены или выбора", () => {
    const form = { ...emptyForm, characters: [characters[2], characters[0]] };
    const result = compare(form);
    for (const paths of [picked, ["characters", "omissions"], ["omissions"]]) {
      const after = applyImport(form, result, paths);
      expect(after.characters).toEqual(form.characters);
      expect(after.omissions ?? []).toEqual([]);
    }
    expect(applyImport(form, result, ["characters", ...picked]).characters?.map(item => item.key)).toEqual(["c1", "c2"]);
  });

  it("сохраняет идентификатор, служебные имена, ручную причину и закрепления у нужных героев и связей", () => {
    const manual = { ...omission("characters[2].quote"), manual: true };
    const form = { ...data, locks: ["characters[2].name", "characters[0].relations[1].label", "book.title"], omissions: [manual],
      characters: [characters[0], characters[1], { ...characters[2], characterId: 12, universeSlug: "cycle", privateAliases: ["Служебное имя"] }] };
    const incoming = [characters[0], characters[1], { ...characters[2], description: "Новый портрет Майкла." }];
    const result = compare(form, JSON.stringify({ id: "10", alerts: [], characters: incoming }));
    const after = applyImport(form, result, ["characters", ...picked]);
    expect(after.characters).toHaveLength(2);
    expect(after.characters?.[1]).toMatchObject({ ...incoming[2], characterId: 12, universeSlug: "cycle", privateAliases: ["Служебное имя"] });
    expect(after.locks).toEqual(["characters[1].name", "characters[0].relations[0].label", "book.title"]);
    expect(after.omissions).toEqual([{ ...manual, path: "characters[1].quote" }]);
    expect(applyImport(form, result, ["characters", "characters[0]"])).toBe(form);
    const changed = { ...after, characters: after.characters?.map(item => ({ ...item, description: "Поздняя правка" })) };
    const undone = undoImport(form, after, changed);
    expect(undone.characters).toEqual(changed.characters);
    expect(undone.locks).toEqual(changed.locks);
    expect(undone.omissions).toEqual(changed.omissions);
  });

  it("отклоняет применение, когда после сравнения список был изменён или закреплён", () => {
    const result = compare();
    for (const form of [{ ...emptyForm, characters: [characters[1]] }, { ...emptyForm, locks: ["characters"] }]) {
      expect(applyImport(form, result, picked)).toBe(form);
    }
  });
});

describe("Отбор фактов в ответе №4", () => {
  const facts = [1, 2, 3, 4, 5].map(n => ({
    title: `История ${n}`, text: `Текст ${n}`, icon: "history_edu",
    sources: [{ title: `Архив ${n}`, url: `https://example.org/archive/${n}`, place: `Лист ${n}` }],
  }));
  facts[2].sources.push({ title: "Письмо", url: "https://example.org/letter/3", place: "Оборот" });
  const quote = { ...facts[0], title: "Слова автора", icon: "format_quote", quoteKind: "author_words" };
  const response = (contextChain: unknown[], patch = {}) => JSON.stringify({ id: "10", contextChain, alerts: [], ...patch });
  const compare = (raw: string, form = data) => compareResponse(form, 4, buildInput(4, 10, form), raw);
  const selected = ["contextChain[0]", "contextChain[2]", "contextChain[4]"];
  const block = (raw: string) => `\`\`\`json\n${raw}\n\`\`\``;

  it.each(["movie", "flag"])("позволяет перенести два факта %s или выбрать любой из них со всеми источниками", icon => {
    const items = [{ ...facts[0], icon }, facts[1], { ...facts[2], icon }, facts[3], quote];
    const result = compare(response(items));
    expect(result.errors).toEqual([]);
    expect(applyImport(data, result, result.selected).contextChain).toEqual(items);
    const chosen = result.selected.filter(path => path !== "contextChain[0]");
    expect(applyImport(data, result, chosen).contextChain).toEqual(items.slice(1));
  });

  it("разрешает одну экранизацию вместе с одним фактом о нескольких достижениях", () => {
    const items = [{ ...facts[0], icon: "movie" }, { ...facts[2], icon: "flag", text: "Премия и миллионный тираж" }, facts[1], facts[3]];
    const result = compare(response(items));
    expect(applyImport(data, result, result.selected).contextChain).toEqual(items);
  });

  it("передаёт три из пяти вместе с их источниками в следующий запрос и снимок, сохраняя порядок ответа", () => {
    const result = compare(response(facts));
    expect(result.errors).toEqual([]);
    expect(result.selected).toEqual(["contextChain[0]", "contextChain[1]", "contextChain[2]", "contextChain[3]", "contextChain[4]"]);
    const after = applyImport(data, result, [...selected].reverse());
    const expected = [facts[0], facts[2], facts[4]];
    expect(after.contextChain).toEqual(expected);
    expect(after.sources).toBeUndefined();
    expect(buildInput(5, 10, after).usedFacts).toEqual(expected);
    expect(buildReviewSnapshot(10, after).card[3].contextChain).toEqual(expected);
    expect(undoImport(data, after, after)).toEqual(data);
  });

  it("позволяет оставить одну цитату, один факт или отказаться от всего без причины", () => {
    const result = compare(response([facts[0], quote]));
    expect(applyImport(data, result, ["contextChain[1]"]).contextChain).toEqual([quote]);
    expect(applyImport(data, result, ["contextChain[0]"]).contextChain).toEqual([facts[0]]);
    const skipped = applyImport(data, result, []);
    expect(skipped.contextChain ?? []).toEqual([]);
    expect(skipped.omissions).toBeUndefined();
    expect(buildInput(5, 10, skipped).usedFacts).toEqual([]);
    expect(compare(response([])).rejected).toBe(false);
  });

  it("принимает один объект с пояснениями до и после, с блоком кода или без него", () => {
    const raw = response([...facts, facts[0], quote], { alerts: ["Проверить даты"] });
    for (const text of [raw, block(raw), block(raw).replace("json", ""), `Истории\n${raw}`, `Истории\n${block(raw)}\nКонец`,
      `Истории\n${block(raw).replace("json", "")}`, `1. История из [архива](https://example.org/1)\n\n${block(raw)}\n`.replaceAll("\n", "\r\n")]) {
      const result = compare(text);
      expect(result.rejected).toBe(false);
      const after = applyImport(data, result, result.selected);
      expect(after.contextChain).toEqual([...facts, facts[0], quote]);
      expect(after.alerts?.chain).toEqual(["Проверить даты"]);
    }
    expect(compareResponse(data, 2, base, `Текст\n${block(message({ guide }))}`).rejected).toBe(false);
  });

  it("не извлекает произвольные фрагменты, второй объект или один из нескольких блоков", () => {
    const raw = response(facts);
    for (const text of [`Истории\n[${raw}]`, `Истории\n${raw.slice(0, -1)}`, `${raw}\n${block(raw)}`,
      `${block(raw)}\nИтог\n${block(raw)}`, `Пример\n\`\`\`txt\nтекст\n\`\`\`\n${block(raw)}`,
      `Истории\n${block(`${raw}\n{}`)}`, `Истории\n${block(raw)}\nВторой ответ: ${raw}`]) {
      expect(compare(text).rejected).toBe(true);
    }
  });

  it("не считает Markdown-ссылку со скобками в URL вторым документом", () => {
    const link = "[Источник](https://ru.wikipedia.org/wiki/Дюна_(роман))";
    const result = compare(`${link}\n${block(response(facts))}\nСм. ${link}`);
    expect(result.rejected).toBe(false);
    expect(applyImport(data, result, result.selected).contextChain).toEqual(facts);
  });

  it("не обходит проверку книги, раздела, общей структуры и лимитов ради исправных соседей", () => {
    for (const raw of [response(facts, { id: "11" }), response(facts, { guide }), response(facts, { extra: 1 }),
      response(facts, { alerts: "текст" }), response(facts, { contextChain: { ...facts } }),
      response([facts[0], null]), response([...facts, facts[0], facts[1]]), response([facts[0], quote, quote]),
      response([...facts, quote, quote, facts[0]]), response([facts[0], { text: "" }], { id: "11" })]) {
      const result = compare(`Истории\n${block(raw)}`);
      expect(result.rejected).toBe(true);
      expect(applyImport(data, result, selected)).toBe(data);
    }
  });

  it("изолирует ошибки источников, сохраняя исходные номера и все проверки других фактов", () => {
    const noSource = { ...facts[1], sources: [] };
    const shop = { ...facts[3], sources: [{ title: "Магазин", url: "https://www.litres.ru/book/2" }] };
    const result = compare(response([facts[0], noSource, facts[2], shop, facts[4]]));
    expect(result.rejected).toBe(false);
    expect(result.errors.map(e => e.path)).toEqual(["contextChain[1].sources"]);
    expect(result.selected).toEqual(["contextChain[0]", "contextChain[2]", "contextChain[3]", "contextChain[4]"]);
    const after = applyImport(data, result, [...selected, "contextChain[1]", "contextChain[3]"]);
    expect(after.contextChain).toEqual([facts[0], facts[2], shop, facts[4]]);
    expect(after.progress.chain).toBe("attention");
    expect(compare(response([facts[0], noSource], { extra: 1 })).rejected).toBe(true);
  });

  it('при повторном импорте оставляет скрытый факт в редакторе, даже если он сменил позицию', () => {
    const form = { ...data, contextChain: [{ ...facts[0], hidden: true }, facts[1]] };
    const result = compare(response([facts[1], facts[0], facts[2]]), form);
    const after = applyImport(form, result, ['contextChain', 'contextChain[0]', 'contextChain[1]', 'contextChain[2]']);
    expect(after.contextChain).toEqual([facts[1], { ...facts[0], hidden: true }, facts[2]]);
  });

  it("не применяет сверку, если между выбором и применением изменились закрепления", () => {
    const result = compare(response(facts));
    const newer = { ...data, locks: ["contextChain"] };
    expect(applyImport(newer, result, result.selected)).toBe(newer);
  });

  it("оставляет скрытый редактором раздел пустым без явной замены и восстанавливает решение при отмене", () => {
    const form = { ...data, contextChain: [], omissions: [{ path: "contextChain", manual: true, reason: "editor_hidden" as const }] };
    const result = compare(response(facts), form);
    expect(result.selected).toEqual([]);
    expect(applyImport(form, result, selected).omissions).toEqual(form.omissions);
    const after = applyImport(form, result, ["contextChain", ...selected]);
    expect(after.omissions).toEqual([]);
    expect(undoImport(form, after, after)).toEqual(form);
  });

  it.each([{ locks: [] }, { locks: ["contextChain"] }, { locks: ["contextChain[0].text"] }])("заменяет старое только с отдельным подтверждением: $locks", ({ locks }) => {
    const form = { ...data, contextChain: [quote], locks };
    const result = compare(response(facts), form);
    expect(result.selected).toEqual([]);
    expect(result.rows.find(r => r.path === "contextChain")?.kind).toBe(locks.length ? "locked" : "conflict");
    for (const paths of [[], selected, ["contextChain"]]) {
      expect(applyImport(form, result, paths).contextChain).toEqual([quote]);
    }
    const after = applyImport(form, result, ["contextChain", ...selected]);
    expect(after.contextChain).toEqual([facts[0], facts[2], facts[4]]);
    expect(undoImport(form, after, after)).toEqual(form);
    const edited = { ...after, contextChain: [facts[3]] };
    expect(undoImport(form, after, edited).contextChain).toEqual(edited.contextChain);
    expect(applyImport(form, compare(response([]), form), ["contextChain"]).contextChain).toEqual([quote]);
    expect(compare(response([quote]), form).selected).toEqual([]);
  });

  it("при замене значка сохраняет защиту совпавших полей, но не самого изменённого значка", () => {
    const old = { ...data, contextChain: [facts[0]], locks: ["contextChain[0].icon", "contextChain[0].text", "contextChain[0].sources[0].url"] };
    const result = compare(response([facts[2], { ...facts[0], icon: "public" }]), old);
    const after = applyImport(old, result, ["contextChain", "contextChain[0]", "contextChain[1]"]);
    expect(after.locks).toEqual(["contextChain[1].text", "contextChain[1].sources[0].url"]);
  });

  it("не угадывает, какой из совпадающих текстов со сменой значка нужно закрепить", () => {
    const old = { ...data, contextChain: [facts[0]], locks: ["contextChain[0].text"] };
    const result = compare(response([{ ...facts[0], icon: "person" }, { ...facts[0], icon: "public" }]), old);
    const after = applyImport(old, result, ["contextChain", "contextChain[0]", "contextChain[1]"]);
    expect(after.locks).toEqual([]);
  });

  it("при сокращении дублей сохраняет закрепление второго экземпляра, а при сохранении обоих не меняет их порядок", () => {
    const form = { ...data, contextChain: [facts[0], facts[0]], locks: ["contextChain[1].text"] };
    const result = compare(response([facts[0], facts[0], facts[1]]), form);
    const chosen = ["contextChain", "contextChain[0]", "contextChain[2]"];
    const after = applyImport(form, result, chosen);
    expect(after.contextChain).toEqual([facts[0], facts[1]]);
    expect(after.locks).toEqual(["contextChain[0].text"]);
    expect(undoImport(form, after, after)).toEqual(form);
    expect(applyImport(form, result, [...chosen, "contextChain[1]"]).locks).toEqual(form.locks);
  });

  it("объединяет закрепления дублей на уцелевшем факте без повторов, в том числе после смены позиции", () => {
    const form = { ...data, contextChain: [facts[0], facts[0]],
      locks: ["book.title", "contextChain[0].text", "contextChain[1].title", "contextChain[1].text", "contextChain[1].sources[0].url"] };
    const result = compare(response([facts[1], facts[0]]), form);
    const after = applyImport(form, result, ["contextChain", "contextChain[0]", "contextChain[1]"]);
    expect(after.contextChain).toEqual([facts[1], facts[0]]);
    expect(after.locks).toEqual(["book.title", "contextChain[1].text", "contextChain[1].title", "contextChain[1].sources[0].url"]);
    expect(undoImport(form, after, after)).toEqual(form);
  });

  it("объединяет закрепления разных полей, но оставляет одну ручную причину пропуска на одном пути", () => {
    const form = { ...data, contextChain: [facts[0], facts[0]], locks: ["contextChain[0].text", "contextChain[1].title"],
      omissions: [
        { path: "contextChain[0].sources[1]", reason: "other" as const, manual: true },
        { path: "contextChain[1].sources[1]", reason: "editor_hidden" as const, manual: true },
      ] };
    const result = compare(response([facts[0], facts[1]]), form);
    const after = applyImport(form, result, ["contextChain", "contextChain[0]", "contextChain[1]"]);
    expect(after.omissions).toEqual([form.omissions[0]]);
    expect(after.locks).toEqual(["contextChain[0].text", "contextChain[0].title"]);
  });

  it("учитывает ручную причину пропуска при выборе одного из одинаковых фактов без закреплений", () => {
    const omission = { path: "contextChain[1].sources[1]", reason: "other" as const, manual: true };
    const form = { ...data, contextChain: [facts[0], facts[0]], omissions: [omission] };
    const result = compare(response([facts[0], facts[1]]), form);
    const after = applyImport(form, result, ["contextChain", "contextChain[0]", "contextChain[1]"]);
    expect(after.omissions).toEqual([{ ...omission, path: "contextChain[0].sources[1]" }]);
  });

  it("при явной замене не привязывает закрепления и причины удалённой истории к другой", () => {
    const form = { ...data, contextChain: [facts[0], facts[2]], locks: ["book.title", "contextChain[0].text", "contextChain[1].title"],
      omissions: [{ path: "contextChain[0].sources[1]", reason: "other" as const, manual: true }] };
    const result = compare(response([facts[1], facts[2], facts[3]]), form);
    const after = applyImport(form, result, ["contextChain", "contextChain[1]", "contextChain[2]"]);
    expect(after.contextChain).toEqual([facts[2], facts[3]]);
    expect(after.locks).toEqual(["book.title", "contextChain[0].title"]);
    expect(after.omissions).toEqual([]);
    expect(undoImport(form, after, after)).toEqual(form);
    const edited = { ...after, contextChain: [facts[4]] };
    const undone = undoImport(form, after, edited);
    expect(undone.contextChain).toEqual(edited.contextChain);
    expect(undone.locks).toEqual(edited.locks);
    expect(undone.omissions).toEqual(edited.omissions);
    const pinned = { ...after, locks: ["book.title", "contextChain[1].text"] };
    expect(undoImport(form, after, pinned).contextChain).toEqual(pinned.contextChain);
    const unrelated = { ...after, locks: [...after.locks!, "book.genre"] };
    expect(undoImport(form, after, unrelated).locks).toEqual([...form.locks, "book.genre"]);
  });
});

describe("Повторный импорт источников гида №2", () => {
  it("объединяет одну ссылку с разными описаниями только внутри гида, повторная вставка ничего не добавляет", () => {
    const first = { title: "Карточка", url, scope: "Аннотация" };
    const other = { ...first, step: "passport" as const, id: "s1" };
    const form = { ...data, sources: [other, { ...first, step: "guide" as const }] };
    const second = { title: "Отзывы о книге", url, scope: "Отзывы о темпе" };
    const page = { ...first, url: `${url}?page=2`, scope: "Фрагмент" };
    const raw = message({ guide, sources: [second, { ...second }, page] });
    const comparison = compareResponse(form, 2, base, raw);
    const next = applyImport(form, comparison, comparison.selected);
    expect(next.sources).toHaveLength(3);
    expect(next.sources?.[0]).toEqual(other);
    const merged = next.sources?.find(item => item.step === "guide" && item.url === url);
    expect(merged?.title).toContain(first.title);
    expect(merged?.title).toContain(second.title);
    expect(merged?.scope?.split("\n")).toEqual([first.scope, second.scope]);
    expect(next.sources?.[2]).toEqual({ ...page, step: "guide" });
    expect(form.sources[1].scope).toBe(first.scope);
    expect(compareResponse(next, 2, base, raw).rows.find(row => row.path === "sources")?.kind).toBe("same");
    expect(undoImport(form, next, next).sources).toEqual(form.sources);
  });

  it("сохраняет исходные записи при снятии выбора и объединяет уже имеющиеся повторы при принятии", () => {
    const source = { title: "Обзор", url, scope: "Начало" };
    const form = { ...data, sources: [source, { ...source, scope: "Сюжет" }].map(s => ({ ...s, step: "guide" as const })) };
    const result = compareResponse(form, 2, base, message({ guide, sources: [source] }));
    expect(applyImport(form, result, ["guide.before"]).sources).toEqual(form.sources);
    expect(applyImport(form, result, ["sources"]).sources).toEqual([{ ...form.sources[0], scope: "Начало\nСюжет" }]);
  });
});

describe("Сравнение ответов №1–6", () => {
  it("принимает все шесть площадок и привязывает пропуск к нужной оценке, не меняя текст ответа", () => {
    const sites = ["ЛитРес", "LiveLib", "MyBook", "Читай-город", "Goodreads", "The StoryGraph"];
    const sources = sites.map((title, i) => ({ id: `s${i}`, title, url: `${url}/${i}`, date: "2026-12-27",
      status: "read", scope: "Карточка", fields: ["ratings"], note: "Сводка оценок" }));
    const ratings = sites.map((site, i) => ({ site, method: "visible", date: "2026-12-27", score: 4.3, scale: 5,
      count: i === 1 ? null : 1630, ref: `s${i}` }));
    const omission = { path: "book.ratings.1.count", reason: "source_unavailable", comment: "book.ratings.1.count — только округлённое число" };
    const result = options(1, { book: { ...book, ratings }, sources, omissions: [omission] });
    expect(result.errors).toEqual([]);
    const next = applyImport(data, result, result.selected);
    expect(next.book.ratings).toEqual(ratings);
    expect(next.omissions).toEqual([{ ...omission, path: "book.ratings[1].count" }]);
  });

  it.each(["book.ratings", "sources"])("не переносит причину без оценки при снятии выбора с %s", unchecked => {
    const source = { id: "s1", title: "Книга", url, date: "2026-12-27", status: "read", scope: "Карточка", fields: ["ratings"], note: "Сводка" };
    const ratings = [{ site: "LiveLib", score: 3.9, scale: 5, count: null, method: "visible", date: "2026-12-27", ref: "s1" }];
    const other = { path: "book.description", reason: "other", comment: "Нет аннотации" };
    const result = options(1, { book: { ...book, ratings }, sources: [source], omissions: [
      { path: "book.ratings.0.count", reason: "source_unavailable", comment: "Число округлено" }, other,
    ] });
    expect(result.selected).toContain("omissions");
    const next = applyImport(data, result, result.selected.filter(path => path !== unchecked));
    expect(next.book.ratings).toBeUndefined();
    expect(next.omissions).toEqual([other]);
  });

  it.each(["book.ratings.0.count", "book.ratings.9.count", "book.ratings.01.count"])(
    "не принимает пропуск по заполненному, несуществующему или неоднозначному пути %s", path => {
      const source = { id: "s1", title: "Книга", url, date: "2026-12-27", status: "read", scope: "Карточка", fields: ["ratings"], note: "Проверено" };
      const ratings = [{ site: "LiveLib", score: 4, scale: 5, count: 12, method: "visible", date: "2026-12-27", ref: "s1" }];
      const result = options(1, { book: { ...book, ratings }, sources: [source], omissions: [{ path, reason: "other", comment: "Сверить" }] });
      expect(result.errors).toContainEqual(expect.objectContaining({ path: "omissions[0].path" }));
      expect(result.selected).not.toContain("omissions");
    });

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
    for (const patch of [{ aliases: ["барон"] }, { originalName: "Барон" }, { name: "Иван Петров", aliases: ["Иван"] }]) {
      const result = compareResponse(form, 6, { ...base, guide, usedFacts: [] }, JSON.stringify({ id: "10", characters: [{ ...hero, ...patch }], alerts: [] }));
      expect(result.errors.map(error => error.message).join(" ")).toMatch("name" in patch ? /сопостав/i : /Служебное имя/);
      expect(applyImport(form, result, ["characters", "characters[0]"]).characters).toEqual(form.characters);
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
    const accepted = compareResponse(initial, 4, input, JSON.stringify({ id: "10", contextChain: [quote], alerts: [] }));
    expect(accepted.selected).toEqual(['contextChain[0]']);
    const invalid = { ...quote, sources: [{ title: 'Сайт', url: 'не ссылка' }] };
    const blocked = compareResponse(initial, 4, input, JSON.stringify({ id: "10", contextChain: [invalid], alerts: [] }));
    expect(blocked.errors[0].path).toContain("sources[0].url");
    expect(blocked.selected).toEqual([]);
    const hero = { key: "a", name: "Пётр", originalName: null, aliases: ["Тайна"], privateAliases: ["Тайна"], role: "main", description: "Герой", traits: [], relations: [], quote: null, sources: [{ title: "Текст", url, scope: "Книга" }] };
    const privateName = compareResponse(initial, 6, input, JSON.stringify({ id: "10", characters: [hero], alerts: [] }));
    expect(privateName.errors[0].path).toBe("characters[0].aliases");
    expect(privateName.selected).toEqual([]);
  });
});
