// src/pages/BookPage/contextChain.spec.ts
// Правила рубрики «За страницами книги»: лимит фактов, отдельная цитата,
// подписи источников и цитат (§1.1–1.3, §2.1–2.2, §9.2).
import { describe, expect, it } from "vitest";
import {
  CONTEXT_FACTS_MAX,
  moreFactsLabel,
  quoteCaption,
  sourcesLabel,
  splitContextChain,
  validSources,
} from "./contextChain";
import type { BookContextChainItem } from "@/lib/bookApi";

const fact = (n: number): BookContextChainItem => ({
  icon: "history",
  title: `Факт ${n}`,
  text: `Текст ${n}`,
});

describe("splitContextChain", () => {
  it("делит блоки на факты и цитату", () => {
    const { facts, quote } = splitContextChain([
      fact(1),
      { icon: "format_quote", title: "Посвящение автора", text: "Кому-то" },
      fact(2),
    ]);

    expect(facts.map((f) => f.title)).toEqual(["Факт 1", "Факт 2"]);
    expect(quote?.text).toBe("Кому-то");
  });

  it("ограничивает факты шестью, цитату не считает", () => {
    const items = [
      ...Array.from({ length: 8 }, (_, i) => fact(i + 1)),
      { icon: "format_quote", title: "", text: "Цитата" },
    ];
    const { facts, quote } = splitContextChain(items);

    expect(facts).toHaveLength(CONTEXT_FACTS_MAX);
    expect(quote).not.toBeNull();
  });

  it("пропускает пустые блоки и не падает на пустом входе", () => {
    expect(splitContextChain(null)).toEqual({ facts: [], quote: null });
    expect(splitContextChain(undefined)).toEqual({ facts: [], quote: null });
    expect(
      splitContextChain([{ icon: "menu_book", title: " ", text: "" }, fact(1)])
        .facts,
    ).toHaveLength(1);
  });
});

describe("sourcesLabel / validSources", () => {
  it("подпись зависит от числа источников", () => {
    expect(sourcesLabel(1)).toBe("Источник");
    expect(sourcesLabel(2)).toBe("Источники (2)");
  });

  it("источник без названия или ссылки не показывается", () => {
    expect(
      validSources([
        { title: "Эксмо", url: "https://cdn.eksmo.ru/a.pdf", place: "с. 7" },
        { title: " ", url: "https://example.com" },
        { title: "Без ссылки", url: "" },
      ]),
    ).toHaveLength(1);
    expect(validSources(undefined)).toEqual([]);
  });
});

describe("quoteCaption", () => {
  const ctx = { bookTitle: "Хет-трик", bookAuthor: "Оливия Линдон" };

  it("цитата из книги", () => {
    expect(
      quoteCaption({ icon: "format_quote", title: "", text: "…" }, ctx),
    ).toBe("Из книги «Хет-трик»");
  });

  it("посвящение и эпиграф с атрибуцией", () => {
    expect(
      quoteCaption(
        {
          icon: "format_quote",
          title: "Посвящение автора",
          text: "…",
          quoteKind: "dedication",
        },
        ctx,
      ),
    ).toBe("Посвящение автора");
    expect(
      quoteCaption(
        {
          icon: "format_quote",
          title: "Оскар Уайльд",
          text: "…",
          quoteKind: "epigraph",
        },
        ctx,
      ),
    ).toBe("Эпиграф к роману · Оскар Уайльд");
  });

  it("слова автора подписываются именем автора", () => {
    expect(
      quoteCaption(
        { icon: "format_quote", title: "", text: "…", quoteKind: "author_words" },
        ctx,
      ),
    ).toBe("Оливия Линдон · Из интервью");
    expect(
      quoteCaption(
        { icon: "format_quote", title: "", text: "…", quoteKind: "author_words" },
        { bookTitle: "Книга", bookAuthor: null },
      ),
    ).toBe("Из интервью");
  });

  it("атрибуция, повторяющая название книги, не дублируется", () => {
    expect(
      quoteCaption(
        { icon: "format_quote", title: "Хет-трик", text: "…" },
        ctx,
      ),
    ).toBe("Из книги «Хет-трик»");
  });
});

describe("moreFactsLabel", () => {
  it("склоняет число фактов", () => {
    expect(moreFactsLabel(1)).toBe("Ещё 1 факт о книге");
    expect(moreFactsLabel(3)).toBe("Ещё 3 факта о книге");
    expect(moreFactsLabel(5)).toBe("Ещё 5 фактов о книге");
    expect(moreFactsLabel(11)).toBe("Ещё 11 фактов о книге");
  });
});
