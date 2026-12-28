// backend/src/modules/books/externalRating.spec.ts
import { describe, it, expect } from "vitest";
import {
  isExternalRatingSource,
  sanitizeExternalRatingSources,
  summarizeExternalRatings,
} from "./externalRating.js";

describe("summarizeExternalRatings", () => {
  it("учитывает Читай-город вместе с российскими площадками, без дублей и резервных оценок", () => {
    const summary = summarizeExternalRatings([
      { platform: "Читай-город", score: 4.3, scale: 5, votes: 1630 },
      { platform: "chitai-gorod.ru", score: 1, scale: 5, votes: 30 },
      { platform: "ЛитРес", score: 4.5, scale: 5, votes: 1630 },
      { platform: "Goodreads", score: 3, scale: 5, votes: 5000 },
    ]);
    expect(summary).toMatchObject({ value: 8.8, votes: 3260 });
    expect(summary?.platforms.map(p => p.label)).toEqual(["ЛитРес", "Читай-город"]);
  });

  it("взвешивает ЛитРес и LiveLib по числу оценок и не смешивает с Goodreads", () => {
    const summary = summarizeExternalRatings([
      { platform: "ЛитРес", score: 4.8, scale: 5, votes: 787 },
      { platform: "LiveLib", score: 4.5, scale: 5, votes: 774 },
      { platform: "Goodreads", score: 4.0, scale: 5, votes: 5000 },
    ]);

    expect(summary).not.toBeNull();
    // (9.6×787 + 9×774) / 1561 = 9.3
    expect(summary!.value).toBe(9.3);
    expect(summary!.votes).toBe(1561);
    expect(summary!.platforms.map((p) => p.key)).toEqual(["litres", "livelib"]);
  });

  it("переходит на Goodreads, если русскоязычных площадок нет", () => {
    const summary = summarizeExternalRatings([
      { platform: "Goodreads", score: 4.2, scale: 5, votes: 100 },
    ]);

    expect(summary).toEqual({
      value: 8.4,
      votes: 100,
      platforms: [
        {
          key: "goodreads",
          label: "Goodreads",
          score: 4.2,
          scale: 5,
          votes: 100,
          normalized: 8.4,
        },
      ],
    });
  });

  it("отбрасывает записи без подтверждённого числа оценок и с битым баллом", () => {
    const summary = summarizeExternalRatings([
      { platform: "ЛитРес", score: 4.8, scale: 5, votes: 0 },
      { platform: "LiveLib", score: 9.6, scale: 5, votes: 12 },
      { platform: "MyBook", score: 4.4, scale: 5, votes: -3 },
    ]);

    expect(summary).toBeNull();
  });

  it("убирает дубли площадки, оставляя запись с большим числом оценок", () => {
    const summary = summarizeExternalRatings([
      { platform: "литрес", score: 4.0, scale: 5, votes: 10 },
      { platform: "ЛитРес", score: 5.0, scale: 5, votes: 90 },
    ]);

    expect(summary!.votes).toBe(90);
    expect(summary!.value).toBe(10);
  });

  it("понимает шкалу 0–10 и строковые числа из JSON-импорта", () => {
    const summary = summarizeExternalRatings([
      { platform: "MyBook", score: "8,6", scale: "10", votes: "250" },
    ]);

    expect(summary!.value).toBe(8.6);
    expect(summary!.votes).toBe(250);
  });

  it("возвращает null для пустых и мусорных данных", () => {
    expect(summarizeExternalRatings(null)).toBeNull();
    expect(summarizeExternalRatings([])).toBeNull();
    expect(summarizeExternalRatings("не json")).toBeNull();
    expect(summarizeExternalRatings([{ platform: "Ozon", score: 5, scale: 5, votes: 9 }])).toBeNull();
  });
});

describe("sanitizeExternalRatingSources", () => {
  it("оставляет площадки приоритетной группы и приводит названия к канону", () => {
    expect(
      sanitizeExternalRatingSources([
        { platform: "storygraph", score: 4, scale: 5, votes: 4 },
        { platform: "майбук", score: 8, scale: 10, votes: 8 },
      ]),
    ).toEqual([{ platform: "MyBook", score: 8, scale: 10, votes: 8 }]);
  });

  it("принимает JSON-строку и возвращает пустой массив при мусоре", () => {
    expect(
      sanitizeExternalRatingSources(
        JSON.stringify([{ platform: "LiveLib", score: 4.5, scale: 5, votes: 774 }]),
      ),
    ).toEqual([{ platform: "LiveLib", score: 4.5, scale: 5, votes: 774 }]);
    expect(sanitizeExternalRatingSources("{oops")).toEqual([]);
    expect(sanitizeExternalRatingSources(undefined)).toEqual([]);
  });
});

describe("isExternalRatingSource", () => {
  it("проверяет площадку, шкалу и число оценок", () => {
    expect(isExternalRatingSource({ platform: "ЛитРес", score: 4.8, scale: 5, votes: 787 })).toBe(true);
    expect(isExternalRatingSource({ platform: "ЛитРес", score: 4.8, scale: 5, votes: 0 })).toBe(false);
    expect(isExternalRatingSource({ platform: "ЛитРес", score: 6, scale: 5, votes: 10 })).toBe(false);
    expect(isExternalRatingSource({ platform: "Ozon", score: 5, scale: 5, votes: 10 })).toBe(false);
  });
});
