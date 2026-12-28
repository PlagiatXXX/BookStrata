// backend/src/modules/books/contextChain.schema.spec.ts
// Схема рубрики «За страницами книги» (§1.1–1.3, §2.2).
import { describe, expect, it } from "vitest";
import {
  CONTEXT_FACTS_MAX,
  CONTEXT_SOURCES_MAX,
  contextChainSchema,
  dropEmptyContextItems,
} from "./contextChain.schema.js";

const fact = (title: string, text = "Текст факта") => ({
  icon: "history",
  title,
  text,
});

const quote = (extra: Record<string, unknown> = {}) => ({
  icon: "format_quote",
  title: "Посвящение автора",
  text: "Посвящается всем, кто остался",
  ...extra,
});

describe("contextChainSchema", () => {
  it("принимает старый блок без источников", () => {
    const parsed = contextChainSchema.parse([fact("Экранизации")]);
    expect(parsed).toEqual([
      { icon: "history", title: "Экранизации", text: "Текст факта" },
    ]);
  });

  it("нормализует источники: пробелы, пустая страница, порядок", () => {
    const parsed = contextChainSchema.parse([
      fact("Зеркальное начало", "Совпадение завязок"),
      {
        icon: "history",
        title: "Название",
        text: "Текст",
        sources: [
          { title: "  Эксмо   PDF ", url: "https://cdn.eksmo.ru/a.pdf", place: " с. 7 " },
          { title: "Интервью", url: "https://example.com/i", place: "" },
        ],
      },
    ]);

    expect(parsed[1].sources).toEqual([
      { title: "Эксмо PDF", url: "https://cdn.eksmo.ru/a.pdf", place: "с. 7" },
      { title: "Интервью", url: "https://example.com/i", place: undefined },
    ]);
  });

  it("цитата получает вид по умолчанию, фактам вид не приписывается", () => {
    const parsed = contextChainSchema.parse([
      { ...fact("Деталь"), quoteKind: "epigraph" },
      quote(),
    ]);

    expect(parsed[0]).not.toHaveProperty("quoteKind");
    expect(parsed[1].quoteKind).toBe("work");
  });

  it("сохраняет явный вид цитаты", () => {
    const parsed = contextChainSchema.parse([quote({ quoteKind: "dedication" })]);
    expect(parsed[0].quoteKind).toBe("dedication");
  });

  it("неизвестный вид цитаты → ошибка", () => {
    expect(() =>
      contextChainSchema.parse([quote({ quoteKind: "song" })]),
    ).toThrow();
  });

  it("источник без названия или с не-http ссылкой → ошибка", () => {
    expect(() =>
      contextChainSchema.parse([
        { ...fact("Деталь"), sources: [{ title: " ", url: "https://a.ru" }] },
      ]),
    ).toThrow();
    expect(() =>
      contextChainSchema.parse([
        { ...fact("Деталь"), sources: [{ title: "Эксмо", url: "eksmo.ru" }] },
      ]),
    ).toThrow();
  });

  it("не блокирует выбор источника Wikipedia редактором", () => {
    expect(
      contextChainSchema.parse([
        {
          ...fact("Деталь"),
          sources: [
            { title: "Википедия", url: "https://ru.wikipedia.org/wiki/X" },
          ],
        },
      ]),
    ).toMatchObject([{ sources: [{ url: 'https://ru.wikipedia.org/wiki/X' }] }]);

    // Официальная ссылка издательства проходит
    expect(
      contextChainSchema.parse([
        {
          ...fact("Деталь"),
          sources: [
            { title: "Эксмо", url: "https://cdn.eksmo.ru/v2/a.pdf" },
          ],
        },
      ]),
    ).toHaveLength(1);
  });

  it(`не больше ${CONTEXT_SOURCES_MAX} источников у блока`, () => {
    const sources = Array.from({ length: CONTEXT_SOURCES_MAX + 1 }, (_, i) => ({
      title: `Источник ${i}`,
      url: `https://example.com/${i}`,
    }));
    expect(() =>
      contextChainSchema.parse([{ ...fact("Деталь"), sources }]),
    ).toThrow();
  });

  it(`не больше ${CONTEXT_FACTS_MAX} фактов и одной цитаты`, () => {
    const facts = Array.from({ length: CONTEXT_FACTS_MAX }, (_, i) =>
      fact(`Факт ${i}`),
    );

    expect(contextChainSchema.parse([...facts, quote()])).toHaveLength(
      CONTEXT_FACTS_MAX + 1,
    );
    expect(() =>
      contextChainSchema.parse([...facts, fact("Седьмой")]),
    ).toThrow(/Не больше 6 фактов/);
    expect(() => contextChainSchema.parse([quote(), quote()])).toThrow(
      /Цитата может быть только одна/,
    );
  });

  it("пустые блоки отбрасываются перед сохранением", () => {
    const parsed = contextChainSchema.parse([
      { icon: "menu_book", title: "  ", text: "" },
      fact("Настоящий факт"),
    ]);

    expect(dropEmptyContextItems(parsed)).toHaveLength(1);
  });
});
