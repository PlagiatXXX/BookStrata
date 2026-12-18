import { describe, expect, it } from "vitest";
import { bookInsightsSchema, sanitizeAndParseBookInsights } from "./bookInsights.schema.js";

const valid = {
  terms: [{ term: "Когнитивная нагрузка", definition: "Объём информации, который удерживает рабочая память.", context: "Глава 2" }],
  frameworks: [{ name: "Пирамида Минто", essence: "Сначала вывод, потом аргументы.", steps: ["Сформулируй мысль", "Подбери аргументы"], useCase: "Доклады" }],
  practices: [{ title: "Дневник мыслей", duration: "10 минут", steps: ["Запиши ситуацию", "Назови мысль"], effect: "Замечать искажения" }],
  evidence: { strength: "частично подтверждено", summary: "Идеи опираются на исследования, но есть упрощения.", supports: ["Есть исследования"], limitations: ["Малая выборка"], critique: ["Упрощение модели"], sources: [{ title: "Research", url: "https://example.com" }], checkedAt: "2026-12-18" },
  questions: ["Что применишь в жизни?"],
};

describe("bookInsightsSchema", () => {
  it("принимает валидный объект", () => {
    expect(bookInsightsSchema.parse(valid)).toMatchObject({ terms: valid.terms });
  });

  it("принимает пустой объект (все блоки скрыты)", () => {
    expect(bookInsightsSchema.parse({})).toEqual({});
  });

  it("отклоняет неверный strength", () => {
    expect(() => bookInsightsSchema.parse({ evidence: { ...valid.evidence, strength: "точно" } })).toThrow();
  });

  it("отклоняет источники с не-http(s) схемой", () => {
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://example.com/file",
      "mailto:test@example.com",
    ]) {
      expect(() =>
        bookInsightsSchema.parse({
          evidence: { ...valid.evidence, sources: [{ title: "Source", url }] },
        }),
      ).toThrow(/http/i);
    }
  });

  it("принимает валидную https-ссылку источника", () => {
    const parsed = bookInsightsSchema.parse({
      evidence: {
        ...valid.evidence,
        sources: [{ title: "Study", url: "https://example.com/study" }],
      },
    });
    expect(parsed.evidence?.sources?.[0]?.url).toBe("https://example.com/study");
  });

  it("отклоняет больше 3 вопросов", () => {
    expect(() =>
      bookInsightsSchema.parse({
        questions: [
          "Первый вопрос для обсуждения?",
          "Второй вопрос для обсуждения?",
          "Третий вопрос для обсуждения?",
          "Четвёртый вопрос для обсуждения?",
        ],
      }),
    ).toThrow();
  });

  it("снимает markdown-обёртку при импорте из ИИ", () => {
    const raw = "```json\n" + JSON.stringify(valid) + "\n```";
    expect(sanitizeAndParseBookInsights(raw).terms?.[0]?.term).toBe("Когнитивная нагрузка");
  });
});
