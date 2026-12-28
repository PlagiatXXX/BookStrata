// src/pages/BookPage/seo.spec.ts
import { describe, it, expect } from "vitest";
import { buildBookJsonLd } from "./seo";

const baseBook = {
  title: "Божественная комедия",
  author: "Данте Алигьери",
  coverImageUrl: "https://example.com/dante.jpg",
  description: "Поэма о путешествии через Ад, Чистилище и Рай.",
  genre: "Поэзия",
  publishedYear: 1321,
  isbn: null,
  url: "https://bookstrata.ru/books/bozhestvennaya-komediya",
};

describe("buildBookJsonLd — сведения о книге", () => {
  it("отличает книгу от её страницы и сохраняет старую карточку без дополнительных полей", () => {
    const ld = buildBookJsonLd(baseBook);
    expect(ld["@id"]).toBe("https://bookstrata.ru/books/bozhestvennaya-komediya#book");
    expect(ld.mainEntityOfPage).toEqual({ "@type": "WebPage", "@id": baseBook.url });
    expect(ld.author).toEqual({ "@type": "Person", name: "Данте Алигьери" });
    for (const key of ["alternateName", "publisher", "translator", "illustrator"]) {
      expect(ld).not.toHaveProperty(key);
    }
  });

  it("перечисляет оригинальное и другие названия без повторов и основного названия", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      editorialInfo: {
        originalTitle: " La divina commedia ",
        alternateTitles: ["Божественная комедия", "La divina commedia", "  ", "Комедия"],
        edition: {},
      },
    });
    expect(ld.alternateName).toEqual(["La divina commedia", "Комедия"]);
  });

  it("привязывает соавторов по исходной позиции, не перенося общую ссылку на первого", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      url: "https://example.org/books/coauthors",
      author: "Первый, Второй, Третий",
      authorSlug: "legacy",
      editorialInfo: { authorNames: [" Первый ", " ", "Второй", "Третий"], edition: {} },
      authorLinks: [{ position: 3, slug: "third" }, { position: 2, slug: "second" }],
    });
    expect(ld.author).toEqual([
      { "@type": "Person", name: "Первый" },
      { "@type": "Person", name: "Второй", url: "https://example.org/authors/second", "@id": "https://example.org/authors/second#person" },
      { "@type": "Person", name: "Третий", url: "https://example.org/authors/third", "@id": "https://example.org/authors/third#person" },
    ]);
  });

  it("не выдаёт автора из старого поля за автора анонимной книги", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      authorSlug: "dante",
      editorialInfo: { anonymous: true, edition: {} },
    });
    expect(ld).not.toHaveProperty("author");
  });

  it("указывает издательство и участников издания, не заменяя год произведения", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      editorialInfo: {
        edition: {
          year: 2022, publisher: " АСТ ",
          translators: ["Анна Ли", " Елена Ли ", "Анна Ли"],
          illustrators: [" ", "Гюстав Доре"],
        },
      },
    });
    expect(ld.publisher).toEqual({ "@type": "Organization", name: "АСТ" });
    expect(ld.translator).toEqual([
      { "@type": "Person", name: "Анна Ли" },
      { "@type": "Person", name: "Елена Ли" },
    ]);
    expect(ld.illustrator).toEqual([{ "@type": "Person", name: "Гюстав Доре" }]);
    expect(ld.datePublished).toBe("1321");
  });

  it("не размечает скрытый формат издания, пустые сведения или повтор основного названия", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      author: "  ",
      editorialInfo: {
        originalTitle: "Божественная комедия",
        edition: { publisher: " eBook ", translators: [" "], illustrators: [] },
      },
    });
    for (const key of ["author", "alternateName", "publisher", "translator", "illustrator"]) {
      expect(ld).not.toHaveProperty(key);
    }
  });
});

describe("buildBookJsonLd — цикл", () => {
  const series = { name: "Ведьмак", slug: "vedmak" };
  const book = { ...baseBook, title: "Меч Предназначения", url: "https://bookstrata.ru/books/mech-prednaznacheniya" };

  it("указывает номер на книге, а не на цикле", () => {
    const ld = buildBookJsonLd({ ...book, series, seriesOrder: 2 });
    expect(ld.position).toBe(2);
    expect(ld.isPartOf).toEqual({
      "@type": "BookSeries",
      "@id": "https://bookstrata.ru/series/vedmak#series",
      url: "https://bookstrata.ru/series/vedmak",
      name: "Ведьмак",
    });
  });

  it("сохраняет нулевой номер и не округляет промежуточные книги", () => {
    expect(buildBookJsonLd({ ...book, series, seriesOrder: 0 }).position).toBe(0);
    expect(buildBookJsonLd({ ...book, series, seriesOrder: 1.5 }).position).toBe("1.5");
  });

  it("не указывает номер без цикла или без номера", () => {
    expect(buildBookJsonLd({ ...book, seriesOrder: 5 })).not.toHaveProperty("position");
    expect(buildBookJsonLd({ ...book, series })).not.toHaveProperty("position");
  });
});

describe("buildBookJsonLd — character", () => {
  it("добавляет character: [{ '@type': 'Person', name }] при наличии персонажей", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      characters: [{ name: "Данте" }, { name: "Вергилий" }],
    });

    expect(ld.character).toEqual([
      { "@type": "Person", name: "Данте" },
      { "@type": "Person", name: "Вергилий" },
    ]);
  });

  it("фильтрует персонажей с пустыми или пробельно-пустыми именами и обрезает пробелы", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      characters: [{ name: "  Данте  " }, { name: "   " }, { name: "" }],
    });

    expect(ld.character).toEqual([{ "@type": "Person", name: "Данте" }]);
  });

  it("дедуплицирует повторяющиеся имена персонажей (с учётом trim)", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      characters: [
        { name: "Данте" },
        { name: "  Данте  " },
        { name: "Вергилий" },
        { name: "Данте" },
      ],
    });

    expect(ld.character).toEqual([
      { "@type": "Person", name: "Данте" },
      { "@type": "Person", name: "Вергилий" },
    ]);
  });

  it("не добавляет поле character, если массив пустой или не передан", () => {
    const withoutField = buildBookJsonLd(baseBook);
    expect("character" in withoutField).toBe(false);

    const withEmpty = buildBookJsonLd({ ...baseBook, characters: [] });
    expect("character" in withEmpty).toBe(false);

    const withNull = buildBookJsonLd({ ...baseBook, characters: null });
    expect("character" in withNull).toBe(false);

    const withBlankOnly = buildBookJsonLd({
      ...baseBook,
      characters: [{ name: "   " }],
    });
    expect("character" in withBlankOnly).toBe(false);
  });
});

describe("buildBookJsonLd — image", () => {
  it("возвращает массив [ogImageUrl, coverImageUrl], если оба заданы и различаются", () => {
    const ld = buildBookJsonLd({
      ...baseBook,
      ogImageUrl: "https://bookstrata.ru/img/og-dante.webp",
    });

    expect(ld.image).toEqual([
      "https://bookstrata.ru/img/og-dante.webp",
      "https://example.com/dante.jpg",
    ]);
  });

  it("возвращает строку coverImageUrl, если ogImageUrl не задан или совпадает с coverImageUrl", () => {
    expect(buildBookJsonLd(baseBook).image).toBe("https://example.com/dante.jpg");
    expect(
      buildBookJsonLd({
        ...baseBook,
        ogImageUrl: "https://example.com/dante.jpg",
      }).image,
    ).toBe("https://example.com/dante.jpg");
  });

  it("исключает encrypted-tbn0.gstatic.com из Book.image", () => {
    const ldWithOg = buildBookJsonLd({
      ...baseBook,
      coverImageUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9Gc123",
      ogImageUrl: "https://bookstrata.ru/img/og-dante.webp",
    });
    expect(ldWithOg.image).toBe("https://bookstrata.ru/img/og-dante.webp");

    const ldWithoutOg = buildBookJsonLd({
      ...baseBook,
      coverImageUrl: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9Gc123",
    });
    expect("image" in ldWithoutOg).toBe(false);
  });
});
