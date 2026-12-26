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

  it("№3: ограничивает оценку сборника и различает основания для complexity по §5.18", () => {
    const prompt = buildPrompt(3, { id: "42" });
    expect(prompt).toContain("Если охват неполный, даже предварительный балл недопустим");
    expect(prompt).toContain("подробная аннотация с явным описанием языка или структуры — preliminary");
    expect(prompt).toContain("фрагмент — preliminary по языку, выводы о структуре ограничены");
    expect(prompt).toContain("содержательная рецензия о языке или структуре — medium");
    expect(prompt).toContain("анализ полного текста выбранного издания — high");
    expect(prompt).toContain("По оригиналу нельзя оценивать язык перевода");
    expect(prompt).toContain("value=null, level=insufficient");
  });
});
