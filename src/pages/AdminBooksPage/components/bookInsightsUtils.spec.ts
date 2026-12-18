import { describe, expect, it } from "vitest";
import { parseBookInsightsJson, validateBookInsights } from "./bookInsightsUtils";

describe("bookInsightsUtils", () => {
  it("парсит JSON в markdown-обёртке", () => {
    const res = parseBookInsightsJson("```json\n{\"questions\":[\"Что применишь в жизни?\"]}\n```");
    expect(res).toEqual({ ok: true, data: { questions: ["Что применишь в жизни?"] } });
  });

  it("возвращает ошибку на битом JSON", () => {
    expect(parseBookInsightsJson("{")).toMatchObject({ ok: false });
  });

  it("отклоняет пустой термин", () => {
    expect(validateBookInsights({ terms: [{ term: "", definition: "Достаточно длинное определение." }] })).toMatch(/термин/i);
  });

  it("отклоняет не-объект", () => {
    expect(parseBookInsightsJson("[]")).toMatchObject({ ok: false });
    expect(parseBookInsightsJson("null")).toMatchObject({ ok: false });
  });

  it("нормализует пустые массивы и пробелы", () => {
    const res = parseBookInsightsJson(
      JSON.stringify({
        terms: [],
        questions: ["  Что применишь в жизни?  "],
        evidence: {
          strength: "спорно",
          summary: "Достаточно длинное резюме.",
          checkedAt: "2026-12-18",
        },
      }),
    );
    expect(res).toEqual({
      ok: true,
      data: {
        questions: ["Что применишь в жизни?"],
        evidence: {
          strength: "спорно",
          summary: "Достаточно длинное резюме.",
          supports: [],
          limitations: [],
          critique: [],
          sources: [],
          checkedAt: "2026-12-18",
        },
      },
    });
  });

  it("проверяет лимиты блоков", () => {
    expect(
      validateBookInsights({
        terms: Array.from({ length: 21 }, (_, i) => ({
          term: `Термин ${i}`,
          definition: "Достаточно длинное определение.",
        })),
      }),
    ).toMatch(/20/);

    expect(
      validateBookInsights({
        frameworks: [{ name: "Фреймворк", essence: "Достаточно длинная суть.", steps: [] }],
      }),
    ).toMatch(/шаг/i);

    expect(
      validateBookInsights({
        questions: ["Коротко"],
      }),
    ).toMatch(/вопрос/i);

    expect(
      validateBookInsights({
        questions: [
          "Первый вопрос для обсуждения?",
          "Второй вопрос для обсуждения?",
          "Третий вопрос для обсуждения?",
          "Четвёртый вопрос для обсуждения?",
        ],
      }),
    ).toMatch(/3/);
  });

  it("проверяет evidence", () => {
    const base = {
      strength: "подтверждено",
      summary: "Достаточно длинное резюме.",
      supports: [],
      limitations: [],
      critique: [],
      sources: [],
      checkedAt: "2026-12-18",
    };
    expect(validateBookInsights({ evidence: base })).toBeNull();
    expect(validateBookInsights({ evidence: { ...base, strength: "нет" } })).toMatch(/доказательств/i);
    expect(validateBookInsights({ evidence: { ...base, checkedAt: "18.12.2026" } })).toMatch(/дата/i);
    expect(
      validateBookInsights({
        evidence: { ...base, sources: [{ title: "Источник", url: "не-url" }] },
      }),
    ).toMatch(/url/i);
  });

  it("отклоняет опасные схемы URL источников (javascript:, data:)", () => {
    const base = {
      strength: "подтверждено",
      summary: "Достаточно длинное резюме.",
      checkedAt: "2026-12-18",
    };
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://example.com/file",
    ]) {
      const res = validateBookInsights({
        evidence: { ...base, sources: [{ title: "Источник", url }] },
      });
      expect(res).toMatch(/http/i);
    }
  });

  it("принимает валидную https-ссылку источника", () => {
    const res = validateBookInsights({
      evidence: {
        strength: "подтверждено",
        summary: "Достаточно длинное резюме.",
        checkedAt: "2026-12-18",
        sources: [{ title: "Исследование", url: "https://example.com/study" }],
      },
    });
    expect(res).toBeNull();
  });

  it("пропускает валидные данные без ошибок", () => {
    expect(validateBookInsights({})).toBeNull();
    expect(
      validateBookInsights({
        terms: [{ term: "Новояз", definition: "Язык контроля." }],
        frameworks: [{ name: "Метод", essence: "Достаточно длинная суть.", steps: ["Шаг первый"] }],
        practices: [{ title: "Практика", steps: ["Шаг первый"] }],
        questions: ["Что применишь в жизни?"],
      }),
    ).toBeNull();
  });
});
