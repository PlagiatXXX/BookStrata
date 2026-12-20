import { describe, expect, it } from "vitest";
import type { SeriesDetail } from "@/lib/seriesApi";
import { buildSeriesMetaDescription } from "./seo";

const emptySeries: SeriesDetail = {
  id: 1,
  name: "Летопись севера",
  slug: "sever",
  description: null,
  coverImageUrl: null,
  authorId: null,
  author: null,
  createdAt: "2026-12-18T00:00:00.000Z",
  updatedAt: "2026-12-18T00:00:00.000Z",
  books: [],
};

describe("buildSeriesMetaDescription", () => {
  it("не обещает список книг, когда в цикле нет опубликованных книг", () => {
    expect(buildSeriesMetaDescription(emptySeries)).toContain(
      "В цикле «Летопись севера» пока нет опубликованных книг",
    );
    expect(buildSeriesMetaDescription(emptySeries)).not.toContain("полный список книг");
  });

  it("описывает доступное содержимое непустого цикла", () => {
    const series = {
      ...emptySeries,
      books: [{
        id: 3,
        slug: "first-book",
        title: "Первая книга",
        author: null,
        coverImageUrl: "",
        genre: null,
        rating: null,
        publishedYear: null,
        ageRating: null,
        seriesOrder: 1,
      }],
    };

    expect(buildSeriesMetaDescription(series)).toContain("1 книга");
    expect(buildSeriesMetaDescription(series)).toContain("хронология");
  });
});
