import { describe, it, expect } from "vitest";
import type { SeriesDetail } from "@/lib/seriesApi";
import {
  computeSeriesStats,
  buildSeriesAutoSummary,
  pickBookMoodBadges,
  computeSeriesDnaProfile,
  buildSeriesFaq,
  resolveGenreTopicHref,
} from "./seriesInsights";

const BASE_SERIES: SeriesDetail = {
  id: 1,
  name: "Гарри Поттер",
  slug: "garri-potter",
  description: null,
  coverImageUrl: null,
  authorId: 1,
  author: { id: 1, name: "Джоан Роулинг", slug: "dzhoan-rouling" },
  createdAt: "2026-11-28T00:00:00.000Z",
  updatedAt: "2026-11-28T00:00:00.000Z",
  books: [
    {
      id: 1,
      slug: "book-1",
      title: "Философский камень",
      author: "Джоан Роулинг",
      coverImageUrl: "/1.webp",
      genre: "Фэнтези",
      rating: 9.6,
      publishedYear: 1997,
      ageRating: "12+",
      seriesOrder: 1,
      seriesRole: "main",
      dnaAxes: {
        storyFocus: 30,
        emotionalWeight: 30,
        pace: 25,
        darkness: 20,
        scope: 35,
        complexity: 25,
      },
      readingMeta: {
        pace: "Динамичный",
        difficulty: "Легкое чтение",
        vibe: "Волшебство",
      },
    },
    {
      id: 2,
      slug: "book-2",
      title: "Дары Смерти",
      author: "Джоан Роулинг",
      coverImageUrl: "/2.webp",
      genre: "Фэнтези",
      rating: 9.0,
      publishedYear: 2007,
      ageRating: "16+",
      seriesOrder: 7,
      seriesRole: "main",
      dnaAxes: {
        storyFocus: 35,
        emotionalWeight: 75,
        pace: 30,
        darkness: 75,
        scope: 80,
        complexity: 55,
      },
      readingMeta: {
        pace: "Динамичный",
        difficulty: "Средняя сложность",
        vibe: "Драма",
      },
    },
  ],
};

describe("seriesInsights", () => {
  it("computeSeriesStats считает годы, средний рейтинг, жанры и число приквелов", () => {
    const withPrequel: SeriesDetail = {
      ...BASE_SERIES,
      books: [
        {
          ...BASE_SERIES.books[0],
          id: 99,
          title: "Предыстория",
          seriesOrder: 0.5,
          seriesRole: "prequel",
          publishedYear: 2016,
          genre: "Приключения",
          rating: 8.4,
        },
        ...BASE_SERIES.books,
      ],
    };

    const stats = computeSeriesStats(withPrequel);

    expect(stats.totalBooks).toBe(3);
    expect(stats.mainBooksCount).toBe(2);
    expect(stats.prequelsCount).toBe(1);
    expect(stats.yearRange).toEqual({ from: 1997, to: 2016 });
    expect(stats.avgRating).toBe(9.0);
    expect(stats.genres).toEqual(["Фэнтези", "Приключения"]);
  });

  it("buildSeriesAutoSummary формирует информативный авто-лид на русском", () => {
    const summary = buildSeriesAutoSummary(BASE_SERIES);

    expect(summary).toContain("Гарри Поттер");
    expect(summary).toContain("Джоан Роулинг");
    expect(summary).toContain("2 книги");
    expect(summary).toContain("1997");
    expect(summary).toContain("2007");
    expect(summary).toContain("Фэнтези");
    expect(summary).toContain("9.3");
  });

  it("pickBookMoodBadges выбирает до 3 читаемых бейджей характера из readingMeta и dnaAxes", () => {
    const badges = pickBookMoodBadges(
      BASE_SERIES.books[0].dnaAxes,
      BASE_SERIES.books[0].readingMeta,
    );

    expect(badges.length).toBeGreaterThanOrEqual(2);
    expect(badges.length).toBeLessThanOrEqual(3);
    expect(badges).toContain("Динамичный");
    expect(badges).toContain("Легкое чтение");
  });

  it("computeSeriesDnaProfile считает средние оси и выявляет эволюцию цикла от первой к последней книге", () => {
    const profile = computeSeriesDnaProfile(BASE_SERIES.books);

    expect(profile).not.toBeNull();
    expect(profile?.booksAnalyzed).toBe(2);
    expect(profile?.averages.darkness).toBe(48);
    expect(profile?.shifts.some((s) => s.toLowerCase().includes("мрачн"))).toBe(true);
    expect(profile?.shifts.some((s) => s.toLowerCase().includes("масштаб"))).toBe(true);
  });

  it("computeSeriesDnaProfile возвращает null, если проанализировано меньше 2 книг", () => {
    const profile = computeSeriesDnaProfile([BASE_SERIES.books[0]]);
    expect(profile).toBeNull();
  });

  it("buildSeriesFaq возвращает 3 релевантных вопроса и учитывает приквелы", () => {
    const withPrequel: SeriesDetail = {
      ...BASE_SERIES,
      books: [
        {
          ...BASE_SERIES.books[0],
          id: 99,
          title: "Нулевой том",
          seriesOrder: 0.5,
          seriesRole: "prequel",
        },
        ...BASE_SERIES.books,
      ],
    };

    const faq = buildSeriesFaq(withPrequel);

    expect(faq).toHaveLength(3);
    expect(faq[0].question).toContain("Сколько книг");
    expect(faq[0].answer).toContain("3");
    expect(faq[1].question).toContain("В каком порядке");
    expect(faq[1].answer).toContain("Нулевой том");
    expect(faq[2].question).toContain("С какой книги");
    expect(faq[2].answer).toContain("Философский камень");
  });

  it("computeSeriesStats и buildSeriesFaq учитывают спин-оффы отдельно от основных и приквелов", () => {
    const withSpinOff: SeriesDetail = {
      ...BASE_SERIES,
      books: [
        ...BASE_SERIES.books,
        {
          ...BASE_SERIES.books[0],
          id: 100,
          title: "Ответвление",
          seriesOrder: 3,
          seriesRole: "spin_off",
        },
      ],
    };

    const stats = computeSeriesStats(withSpinOff);
    expect(stats.totalBooks).toBe(3);
    expect(stats.mainBooksCount).toBe(2);
    expect(stats.prequelsCount).toBe(0);
    expect(stats.spinOffsCount).toBe(1);

    expect(buildSeriesAutoSummary(withSpinOff)).toContain("1 спин-офф");

    const faq = buildSeriesFaq(withSpinOff);
    expect(faq[0].answer).toContain("2 основные книги и 1 спин-офф");
    expect(faq[1].answer).toContain("Спин-оффы («Ответвление»)");
    // спин-офф не становится «первой основной книгой» в совете старта
    expect(faq[2].answer).toContain("Философский камень");
  });

  it("resolveGenreTopicHref мапит известные жанры на /topics/:id и возвращает null для неизвестных", () => {
    expect(resolveGenreTopicHref("Фэнтези")).toBe("/topics/fantasy");
    expect(resolveGenreTopicHref("Научная фантастика")).toBe("/topics/sci-fi");
    expect(resolveGenreTopicHref("Славянское фэнтези")).toBe("/topics/slavic-fantasy");
    expect(resolveGenreTopicHref("Пьеса")).toBeNull();
    expect(resolveGenreTopicHref(null)).toBeNull();
  });
});
