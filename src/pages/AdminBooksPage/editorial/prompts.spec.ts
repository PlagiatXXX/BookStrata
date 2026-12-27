import { describe, expect, it } from "vitest";
import { buildPrompt } from "./prompts";

describe("buildPrompt", () => {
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

  it("№6: не требует источники персонажей в промпте", () => {
    const prompt = buildPrompt(6, { id: "42" });
    expect(prompt).not.toContain('"sources":[{"title":"…","url":"прямая ссылка","scope":"материал и что он подтверждает"}]');
    expect(prompt).not.toContain("Обоснуй черты и связи в scope соответствующего источника");
    expect(prompt).toContain('"quote":null}');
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
