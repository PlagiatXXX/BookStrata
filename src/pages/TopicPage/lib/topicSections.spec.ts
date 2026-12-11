import { describe, it, expect } from "vitest";
import { buildSlugIndex, matchTropeBooks } from "./matchTropeBooks";
import { selectTopBooks, buildFaqJsonLd, buildTopBooksJsonLd } from "./topicJsonLd";
import type { TopicBook } from "@/types/topic";

const book = (id: number, slug: string | null): TopicBook => ({
  id,
  slug,
  title: `Книга ${id}`,
  author: "Автор",
  authorRef: null,
  series: null,
  coverImageUrl: "",
  publishedYear: 2020,
  tags: [],
  editorialRating: null,
  collectionsCount: 1,
  mood: null,
  stats: { votes: 0, overall: null, stddev: null, histogram: [0, 0, 0, 0, 0], readers: 0, shelved: 0, dropped: 0 },
});

describe("matchTropeBooks (по slug)", () => {
  const index = buildSlugIndex([book(1, "ono"), book(2, "shining"), book(3, null)]);

  it("сохраняет редакторский порядок, пропускает отсутствующие и дубли", () => {
    const matched = matchTropeBooks(["shining", "missing", "ono", "shining"], index);
    expect(matched.map((b) => b.id)).toEqual([2, 1]);
  });

  it("книги без slug в индекс не попадают", () => {
    expect(index.has("ono")).toBe(true);
    expect([...index.values()].map((b) => b.id)).not.toContain(3);
  });
});

describe("selectTopBooks / JSON-LD", () => {
  const books = [book(1, "ono"), book(2, "shining"), book(3, null)];

  it("топ берётся по topBookIds в их порядке, отсутствующие пропускаются", () => {
    const top = selectTopBooks(books, {
      topBookIds: [3, 1, 99],
      controversialId: null,
      underratedId: null,
      mostDroppedId: null,
      authors: [],
      totalVotes: 0,
    });
    expect(top.map((b) => b.id)).toEqual([3, 1]);
  });

  it("без insights → пустой топ", () => {
    expect(selectTopBooks(books, undefined)).toEqual([]);
    expect(selectTopBooks(books, null)).toEqual([]);
  });

  it("FAQPage JSON-LD повторяет тексты страницы 1-в-1", () => {
    const items = [{ q: "Вопрос?", a: "Ответ." }];
    expect(buildFaqJsonLd(items)).toEqual({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        { "@type": "Question", name: "Вопрос?", acceptedAnswer: { "@type": "Answer", text: "Ответ." } },
      ],
    });
  });

  it("ItemList включает только книги со slug, позиции подряд", () => {
    const ld = buildTopBooksJsonLd(books, "Ужасы", "https://bookstrata.ru");
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Книга 1", url: "https://bookstrata.ru/books/ono" },
      { "@type": "ListItem", position: 2, name: "Книга 2", url: "https://bookstrata.ru/books/shining" },
    ]);
  });
});
