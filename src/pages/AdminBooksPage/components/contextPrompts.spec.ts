import { describe, expect, it } from "vitest";
import type { ContextChainItem } from "@/lib/adminBooksApi";
import {
  buildFactCheckPrompt,
  buildFactsPrompt,
  buildFinalReviewPrompt,
  collectSourcesText,
  factsToJson,
  parseFactsJson,
  parseReviewJson,
  reviewConclusion,
} from "./contextPrompts";

const book = {
  title: "Великий Гэтсби",
  author: "Фрэнсис Скотт Фицджеральд",
  genre: "Классика",
  tags: ["Американская литература", "XX век"],
  description: "История о мечте и её цене.",
};

const fact: ContextChainItem = {
  icon: "history_edu",
  title: "Название придумала Зельда",
  text: "Фицджеральд долго работал с рабочим названием.",
  sources: [
    {
      title: "Письма Фицджеральда Перкинсу",
      url: "https://example.com/letters",
      place: "1924",
    },
  ],
};

const quote: ContextChainItem = {
  icon: "format_quote",
  title: "Слова автора о книге",
  text: "«Я хотел написать что-то новое».",
  quoteKind: "author_words",
  sources: [{ title: "Интервью", url: "https://example.com/interview" }],
};

describe("buildFactsPrompt", () => {
  const prompt = buildFactsPrompt(book);

  it("подставляет метаданные книги", () => {
    expect(prompt).toContain("«Великий Гэтсби» — Фрэнсис Скотт Фицджеральд");
    expect(prompt).toContain("Жанр: Классика");
    expect(prompt).toContain("Американская литература, XX век");
  });

  it("задаёт лимиты рубрики и формат JSON", () => {
    expect(prompt).toContain("До 6 фактов и одна необязательная цитата");
    expect(prompt).toContain('"sources"');
    expect(prompt).toContain("только валидный JSON-массив");
    expect(prompt).toContain("format_quote");
  });

  it("перечисляет запрещённые площадки §2.3", () => {
    expect(prompt).toContain("Wikipedia");
    expect(prompt).toContain("ЛитРес");
    expect(prompt).toContain("Flibusta, LibGen, Royallib, LitMir");
  });

  it("запрещает спойлеры и выдумки", () => {
    expect(prompt).toContain("Без спойлеров");
    expect(prompt).toContain("Догадки и интерпретации без источника не публикуются");
  });
});

describe("factsToJson / collectSourcesText", () => {
  it("сериализует факты и цитату в читаемый JSON", () => {
    const json = factsToJson([fact, quote]);
    expect(json).toContain('"title": "Название придумала Зельда"');
    expect(JSON.parse(json)).toHaveLength(2);
  });

  it("собирает плоский список источников", () => {
    const text = collectSourcesText([fact, quote]);
    expect(text).toContain("«Название придумала Зельда»: Письма Фицджеральда Перкинсу — https://example.com/letters (1924)");
    expect(text).toContain("«Слова автора о книге»: Интервью — https://example.com/interview");
  });

  it("пишет «источников нет», когда их нет", () => {
    expect(collectSourcesText([{ icon: "movie", title: "Фильм", text: "…" }])).toBe(
      "- источников нет",
    );
  });
});

describe("buildFactCheckPrompt", () => {
  const prompt = buildFactCheckPrompt(book, [fact, quote]);

  it("вставляет проверяемый JSON и список источников", () => {
    expect(prompt).toContain("Название придумала Зельда");
    expect(prompt).toContain("https://example.com/letters");
    expect(prompt).toContain("Источники, на которые опирался автор рубрики");
  });

  it("ограничивает проверку фактами и цитатой", () => {
    expect(prompt).toContain("Проверяешь только рубрику «За страницами книги»");
    expect(prompt).toContain('"section": "факты | цитата"');
  });

  it("требует веб-поиск и JSON без обёртки", () => {
    expect(prompt).toContain("Обязательно используй веб-поиск");
    expect(prompt).toContain("Верни только валидный JSON");
    expect(prompt).toContain('"action": "fix | recheck | remove"');
  });
});

describe("buildFinalReviewPrompt", () => {
  const report = '{"summary":"одна ошибка","issues":[]}';
  const prompt = buildFinalReviewPrompt(book, [fact], report);

  it("подставляет факты и отчёт фактчекера", () => {
    expect(prompt).toContain("Название придумала Зельда");
    expect(prompt).toContain(report);
  });

  it("требует итоговый массив facts и заключение", () => {
    expect(prompt).toContain('"facts": [');
    expect(prompt).toContain('"conclusion": "ready | attention_needed | fix_required | unverified"');
  });

  it("напоминает, что редактор ставит финальную точку", () => {
    expect(prompt).toContain("окончательное утверждение и публикация остаются за редактором");
  });
});

describe("parseFactsJson", () => {
  it("разбирает массив фактов и цитаты", () => {
    const result = parseFactsJson(JSON.stringify([fact, quote]));
    expect("items" in result && result.items).toHaveLength(2);
    if ("items" in result) {
      expect(result.items[1].quoteKind).toBe("author_words");
    }
  });

  it("снимает markdown-обёртку и вводный текст", () => {
    const raw = `Готово:\n\`\`\`json\n${JSON.stringify([fact])}\n\`\`\``;
    const result = parseFactsJson(raw);
    expect("items" in result && result.items[0].title).toBe("Название придумала Зельда");
  });

  it("понимает объект с полем facts", () => {
    const result = parseFactsJson(JSON.stringify({ facts: [fact] }));
    expect("items" in result && result.items).toHaveLength(1);
  });

  it("отбрасывает пустые источники и пустые блоки", () => {
    const result = parseFactsJson(
      JSON.stringify([
        { icon: "movie", title: "Фильм", text: "Текст", sources: [{ title: "", url: "" }] },
        { icon: "movie", title: "", text: "" },
      ]),
    );
    expect("items" in result && result.items).toHaveLength(1);
    if ("items" in result) expect(result.items[0].sources).toBeUndefined();
  });

  it("ставит вид цитаты по умолчанию и не переносит его на факты", () => {
    const result = parseFactsJson(
      JSON.stringify([
        { icon: "format_quote", title: "Цитата", text: "«…»" },
        { icon: "movie", title: "Факт", text: "…", quoteKind: "epigraph" },
      ]),
    );
    if ("items" in result) {
      expect(result.items[0].quoteKind).toBe("work");
      expect(result.items[1].quoteKind).toBeUndefined();
    }
  });

  it("ругается на не-JSON", () => {
    const result = parseFactsJson("не json вовсе");
    expect("error" in result && result.error).toMatch(/JSON/);
  });

  it("требует корректные данные ссылки, но не отклоняет её по домену", () => {
    const noUrl = parseFactsJson(
      JSON.stringify([{ icon: "movie", title: "Ф", text: "…", sources: [{ title: "Т" }] }]),
    );
    expect("error" in noUrl && noUrl.error).toMatch(/название, и ссылка/);

    const parsed = parseFactsJson(
      JSON.stringify([
        {
          icon: "movie",
          title: "Ф",
          text: "…",
          sources: [{ title: "Вики", url: "https://ru.wikipedia.org/wiki/Гэтсби" }],
        },
      ]),
    );
    expect(parsed).toMatchObject({ items: [{ sources: [{ title: 'Вики' }] }] });
  });

  it("проверяет лимиты: шесть фактов и одна цитата", () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({
      icon: "movie",
      title: `Факт ${i}`,
      text: "…",
    }));
    const tooMany = parseFactsJson(JSON.stringify(seven));
    expect("error" in tooMany && tooMany.error).toMatch(/Не больше 6 фактов/);

    const twoQuotes = parseFactsJson(JSON.stringify([quote, quote]));
    expect("error" in twoQuotes && twoQuotes.error).toMatch(/Цитата может быть только одна/);
  });

  it("ругается на пустой массив", () => {
    const result = parseFactsJson("[]");
    expect("error" in result && result.error).toMatch(/ни одного заполненного факта/);
  });
});

describe("parseReviewJson / reviewConclusion", () => {
  it("достаёт исправленный массив из ответа ревью", () => {
    const result = parseReviewJson(JSON.stringify({ conclusion: "ready", facts: [fact, quote] }));
    expect("items" in result && result.items).toHaveLength(2);
  });

  it("читает заключение и молчит на мусоре", () => {
    expect(reviewConclusion('{"conclusion":"fix_required"}')).toBe("fix_required");
    expect(reviewConclusion("не json")).toBeNull();
    expect(reviewConclusion('{"conclusion":42}')).toBeNull();
  });
});
