import { describe, expect, it } from "vitest";
import { validateResponse } from "../../../../shared/editorial/validate";
import { buildInput } from "./buildInput";
import { draftFixture } from "./fixtures.test-utils";
import { buildPrompt } from "./prompts";

describe("buildPrompt", () => {
  it("№1: просит проверить Читай-город, выделить решения и использовать индекс в скобках", () => {
    const [rules] = buildPrompt(1, { id: "10" }).split("\nВход:\n");
    expect(rules).toMatch(/Проверяй [^\n]*Читай-город[^\n]*резерв Goodreads/);
    expect(rules).toContain("book.ratings[1].count");
    expect(rules).toContain("Важно:");
    expect(rules).toMatch(/sources\[\]\.note[^\n]*alerts/);
  });

  it.each([
    [1, "book"], [2, "guide"], [3, "dna"], [4, "contextChain"], [5, "insights"], [6, "characters"],
  ] as const)("№%i: самостоятельная инструкция, пример ответа и один JSON после Вход:", (step, field) => {
    const input = { id: "42", notes: ['Строка с «кавычками» и "JSON".\nВход:\n$&'] };
    const prompt = buildPrompt(step, input);
    const parts = prompt.split("\nВход:\n");

    expect(parts).toHaveLength(2);
    const [instructions, json] = parts;
    expect(instructions).toContain("Нет доступа к материалам");
    expect(instructions).toContain("словарь имён");
    expect(instructions).not.toContain("```");
    const example = instructions.split("\n").find(line => line.startsWith('{"id":'));
    expect(JSON.parse(example!)).toHaveProperty(field);
    expect(JSON.parse(json)).toEqual(input);
  });

  it.each([
    [1, "завязка через героя и препятствие", /чего хочет герой и что ему мешает/i],
    [3, "редакционная характеристика вместо пересказа", /analysis[^\n]*тон[^\n]*динамик[^\n]*масштаб[^\n]*тем/i],
    [5, "отбор вопросов для обсуждения именно этой книги", /самые сильные вопросы для обсуждения[^\n]*именно этой книги/i],
    [6, "роль героя к завязке без перечисления черт", /не дублируй traits/i],
  ] as const)("№%i: %s", (step, _, rule) => {
    const [instructions] = buildPrompt(step, { id: "42" }).split("\nВход:\n");
    expect(instructions).toMatch(rule);
  });

  it("№2: предлагает ракурс для чтения и оставляет место для книги без полезной подсказки", () => {
    const input = buildInput(2, 42, draftFixture().payload);
    const [rules] = buildPrompt(2, input).split("\nВход:\n");
    expect(rules).toMatch(/howToRead — [^\n]*ракурс[^\n]*нон-фикшн[^\n]*null/i);
    expect(rules).not.toMatch(/по чему это заметить|поглядывайте на часы в заголовках/i);
    expect(rules).toMatch(/before — [^\n]*именно (этой|к этой) книг/i);

    const response = { id: input.id, guide: { short_hook: null, howToRead: null, likes: [], friction: [], before: [] }, sources: [], alerts: [] };
    expect(validateResponse(2, input, JSON.stringify(response))).toMatchObject({ status: "valid", errors: [] });
  });

  it("№2: объясняет особенности без приговора книге, не смягчает чувствительные темы и просит перечитать текст", () => {
    const [rules] = buildPrompt(2, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/friction — [^\n]*ожидание[^\n]*особенность/i);
    expect(rules).toMatch(/friction — [^\n]*не более трёх[^\n]*без обязательного минимума/i);
    expect(rules).toMatch(/Важно:[^\n]*Справка:/);
    expect(rules).not.toMatch(/кому пропустить эту книгу|исключи [^\n]*предупреждения о содержании/i);
    expect(rules).toMatch(/чувствительн[^\n]*прямо/i);
    expect(rules).toMatch(/вслух[^\n]*с первого раза/i);
  });

  it("№2: обе стороны рекомендации показаны на примере, который принимает импорт гида", () => {
    const input = buildInput(2, 42, draftFixture().payload);
    const [rules] = buildPrompt(2, input).split("\nВход:\n");
    expect(rules).toMatch(/вымышленной книги[^\n]*не переноси[^\n]*в ответ/i);
    const example = JSON.parse(rules.split("\n").find(line => line.startsWith('{"id":'))!);
    const { short_hook, howToRead, likes, friction } = example.guide;
    expect(short_hook).toEqual(expect.any(String));
    expect(howToRead).toMatch(/\S/);
    expect(howToRead).not.toBe(short_hook);
    for (const [pair] of [likes, friction]) {
      expect(pair).toMatchObject({ preference: expect.stringMatching(/\S/), reason: expect.stringMatching(/\S/) });
      expect(pair.preference).not.toMatch(/^Если вам/i);
    }
    expect(rules).not.toContain('"preference":"Если вам…"');
    expect(validateResponse(2, input, JSON.stringify({ ...example, id: input.id }))).toMatchObject({
      status: "valid", errors: [],
    });
  });

  it("№5: просит объяснять реалии без назидания и отделять возможную отсылку от замысла автора", () => {
    const [rules] = buildPrompt(5, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/общеизвестн/i);
    expect(rules).toMatch(/без назидани|не поучай/i);
    expect(rules).toMatch(/отсылк[^\n]*замыс/i);
    expect(rules).toMatch(/Важно:[^\n]*Справка:/);
  });

  it("№5: различает вопросы о конфликте героев и тезисах нон-фикшна, исключает подсказки и спойлеры", () => {
    const [rules] = buildPrompt(5, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/геро[^\n]*конфликт/i);
    expect(rules).toMatch(/очевидн[^\n]*ответ/i);
    expect(rules).toMatch(/нон-фикшн[^\n]*тезис/i);
    expect(rules).toMatch(/безопасна до чтения|без спойлеров/i);
  });

  it("№4: четыре факта — цель поиска, а не повод выдумывать недостающие", () => {
    const [rules] = buildPrompt(4, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/четыре содержательных факта/i);
    expect(rules).toMatch(/экранизац[^\n]*наград[^\n]*смени тему поиска/i);
    expect(rules).toMatch(/меньше четырёх[^\n]*только подтверждённые/i);
    expect(rules).toMatch(/количество фактов[^\n]*не повод[^\n]*alerts/i);
    expect(rules).toMatch(/contextChain[^\n]*0–6 фактов[^\n]*максимум одна цитата/i);
  });

  it("№4: сначала истории и цитата для чтения, затем один переносимый блок с теми же данными", () => {
    const [rules] = buildPrompt(4, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/сначала[^\n]*нумерованн[^\n]*истори[^\n]*цитат/i);
    expect(rules).toMatch(/затем[^\n]*один[^\n]*блок кода[^\n]*json/i);
    expect(rules).toMatch(/дословно[^\n]*заголовки[^\n]*текст[^\n]*источники/i);
    expect(rules).not.toMatch(/JSON без Markdown/i);
  });

  it("№4: ставит одну экранизацию и один факт о достижениях выше остальных историй", () => {
    const [rules] = buildPrompt(4, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/одну экранизацию[^\n]*movie/i);
    expect(rules).toMatch(/достижени[^\n]*один факт[^\n]*flag/i);
    expect(rules).toMatch(/тираж[^\n]*перевод/i);
    expect(rules).toMatch(/остальные места[^\n]*создани/i);
    expect(rules).toMatch(/movie[^\n]*theater_comedy[^\n]*страниц[уы] автора/i);
  });

  it("№4: подписи под значками короткие, но не ограничивают название источника", () => {
    const [rules] = buildPrompt(4, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/заголовок факта[^\n]*2–5 слов[^\n]*25[^\n]*35 знаков/i);
    expect(rules).toMatch(/название источника[^\n]*200 знаков/i);
    expect(rules).toMatch(/без (?:спойлеров и )?кликбейта/i);
  });

  it("№6: не требует источники персонажей в промпте", () => {
    const prompt = buildPrompt(6, { id: "42" });
    expect(prompt).not.toContain('"sources":[{"title":"…","url":"прямая ссылка","scope":"материал и что он подтверждает"}]');
    expect(prompt).not.toContain("Обоснуй черты и связи в scope соответствующего источника");
    expect(prompt).toContain('"quote":null}');
  });

  it("№6: не переносит спорные связи в портрет, ищет характерные реплики и поясняет пропуски", () => {
    const [rules] = buildPrompt(6, { id: "42" }).split("\nВход:\n");
    expect(rules).toMatch(/вслух[^\n]*штамп/i);
    expect(rules).toMatch(/расходятся[^\n]*description[^\n]*relations[^\n]*alerts/i);
    expect(rules).toMatch(/главных героев[^\n]*реплик[^\n]*характер/i);
    expect(rules).toMatch(/Важно:[^\n]*Справка:/);
    expect(rules).toContain('"path":"characters[0].quote"');
    expect(rules).toMatch(/общая причина[^\n]*один раз[^\n]*alerts/i);
  });

  it("№3: каждая ось обязательна, слабая уверенность — preliminary, а не null", () => {
    const prompt = buildPrompt(3, { id: "42" });
    expect(prompt).toContain('"value":50,"level":"preliminary"');
    expect(prompt).not.toContain("даже предварительный балл недопустим");
    expect(prompt).not.toContain("Без них оставь null");
    expect(prompt).not.toContain("level=insufficient");
    expect(prompt).toContain("примерная оценка по косвенным признакам");
    expect(prompt).toContain("подробная аннотация с явным описанием языка или структуры — preliminary");
    expect(prompt).toContain("По оригиналу нельзя оценивать язык перевода");
  });
});
