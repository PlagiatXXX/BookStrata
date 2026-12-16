import { describe, it, expect } from "vitest";
import {
  slugifySeriesName,
  resolveExpectedUniverseSlug,
} from "./charactersEditorUtils";

describe("slugifySeriesName (фронтовый порт бэкового)", () => {
  it("транслитерирует кириллицу как backend series.schema", () => {
    expect(slugifySeriesName("Голодные игры")).toBe("golodnye-igry");
    expect(slugifySeriesName("Ведьмак")).toBe("vedmak");
  });

  it("латиницу приводит к kebab-case", () => {
    expect(slugifySeriesName("The Witcher")).toBe("the-witcher");
    expect(slugifySeriesName("  Dune:  Messiah ")).toBe("dune-messiah");
  });

  it("пустой результат → fallback 'series', как на бэке", () => {
    expect(slugifySeriesName("!!!")).toBe("series");
  });
});

describe("resolveExpectedUniverseSlug", () => {
  it("берёт самый частый slug уже существующих персонажей книги", () => {
    expect(
      resolveExpectedUniverseSlug({
        selectedSeriesSlug: "mistborn",
        seriesQuery: "Mistborn",
        existingUniverseSlugs: ["cosmere", "cosmere", "other"],
      }),
    ).toBe("cosmere");
  });

  it("без существующих персонажей — slug выбранной серии из БД", () => {
    expect(
      resolveExpectedUniverseSlug({
        selectedSeriesSlug: "vedmak",
        seriesQuery: "Ведьмак",
        existingUniverseSlugs: [null],
      }),
    ).toBe("vedmak");
  });

  it("серия только набрана (не создана) — slugify названия серии", () => {
    expect(
      resolveExpectedUniverseSlug({
        selectedSeriesSlug: null,
        seriesQuery: "Голодные игры",
        existingUniverseSlugs: [],
      }),
    ).toBe("golodnye-igry");
  });

  it("без серии и без персонажей — null", () => {
    expect(
      resolveExpectedUniverseSlug({
        selectedSeriesSlug: null,
        seriesQuery: "",
        existingUniverseSlugs: [null, ""],
      }),
    ).toBeNull();
  });
});
