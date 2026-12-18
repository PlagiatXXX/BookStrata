import { describe, it, expect } from "vitest";
import type { BookCharacterInput } from "@/lib/adminBooksApi";
import {
  normalizeCharactersForSave,
  parseAiCharactersJson,
  slugifySeriesName,
  resolveExpectedUniverseSlug,
  validateBookCharacters,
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

describe("quote персонажа", () => {
  const base: BookCharacterInput = {
    name: "Геральт",
    aliases: [],
    universeSlug: null,
    role: "protagonist",
    summary: "Ведьмак-мутант, охотник на чудовищ из Ривии.",
    quote: "  «Зло — это зло.»  ",
    traits: [],
    relations: [],
  };

  it("normalizeCharactersForSave тримит quote и пустую строку превращает в null", () => {
    expect(normalizeCharactersForSave([base])[0].quote).toBe("«Зло — это зло.»");
    expect(
      normalizeCharactersForSave([{ ...base, quote: "   " }])[0].quote,
    ).toBeNull();
  });

  it("validateBookCharacters отклоняет цитату длиннее 300 символов", () => {
    expect(
      validateBookCharacters([{ ...base, quote: "а".repeat(301) }]),
    ).toMatch(/цитата/i);
  });

  it("parseAiCharactersJson читает quote и подставляет null при отсутствии", () => {
    const parsed = parseAiCharactersJson(
      JSON.stringify([
        {
          name: "Геральт",
          aliases: [],
          role: "protagonist",
          summary: "Ведьмак-мутант, охотник на чудовищ из Ривии.",
          quote: "  «Зло — это зло.»  ",
          traits: [],
          relations: [],
        },
        {
          name: "Лютик",
          aliases: [],
          role: "supporting",
          summary: "Странствующий бард и верный спутник ведьмака.",
          traits: [],
          relations: [],
        },
      ]),
    );
    expect(parsed.items?.[0].quote).toBe("«Зло — это зло.»");
    expect(parsed.items?.[1].quote).toBeNull();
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
