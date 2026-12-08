import { describe, expect, it } from "vitest";
import { buildAuthorSeoTitle, buildAuthorDescription } from "./seo";

describe("buildAuthorSeoTitle", () => {
  it("формирует title с хвостом-запросом (бренд добавит SEOHead)", () => {
    expect(buildAuthorSeoTitle("Лев Толстой")).toBe(
      "Лев Толстой — все книги: рейтинг и библиография",
    );
  });

  it("имя с спецсимволами не ломает title", () => {
    expect(buildAuthorSeoTitle("O'Brien & Co")).toBe(
      "O'Brien & Co — все книги: рейтинг и библиография",
    );
  });
});

describe("buildAuthorDescription", () => {
  it("короткий первый абзац целиком", () => {
    expect(buildAuthorDescription("Описание автора. Второе предложение.")).toBe(
      "Описание автора. Второе предложение.",
    );
  });

  it("берёт только первый абзац из многострочного текста", () => {
    expect(buildAuthorDescription("Первый абзац.\nВторой абзац.")).toBe("Первый абзац.");
  });

  it("длинный текст обрезается до 155 символов по границе слова с многоточием", () => {
    const long = "Слово слова слово ".repeat(30);
    const result = buildAuthorDescription(long);
    expect(result.length).toBeLessThanOrEqual(156);
    expect(result.endsWith("…")).toBe(true);
    expect(result).not.toContain("  ");
  });

  it("fallback без seoDescription", () => {
    const result = buildAuthorDescription(null);
    expect(result).toContain("BookStrata");
    expect(result.length).toBeGreaterThan(0);
  });

  it("null и undefined не падают", () => {
    expect(buildAuthorDescription(null)).toBe(buildAuthorDescription(undefined));
  });

  it("без текста, с контекстом: уникальное описание из фактов автора", () => {
    const result = buildAuthorDescription(null, {
      name: "Брэндон Сандерсон",
      bookCount: 12,
      genres: ["фэнтези", "фантастика", "приключения"],
      topBookTitles: ["Архив бури", "Туманный воин"],
    });
    expect(result).toContain("Брэндон Сандерсон");
    expect(result).toContain("12 книг");
    expect(result).toContain("фэнтези, фантастика");
    expect(result).not.toContain("приключения");
    expect(result).toContain("«Архив бури»");
    expect(result).toContain("«Туманный воин»");
    expect(result.length).toBeLessThanOrEqual(156);
  });

  it("одна книга: отдельный формат с названием", () => {
    expect(
      buildAuthorDescription(undefined, {
        name: "Анна Зен",
        bookCount: 1,
        genres: ["фэнтези"],
        topBookTitles: ["Падение чёрного неба"],
      }),
    ).toBe(
      "Анна Зен — книга «Падение чёрного неба» и её рейтинг на BookStrata: библиография автора, оценки и тир-листы читателей.",
    );
  });

  it("плюрализация счётчика книг", () => {
    const ctx = { name: "Автор Тест", genres: [], topBookTitles: [] };
    expect(buildAuthorDescription(null, { ...ctx, bookCount: 2 })).toContain("2 книги");
    expect(buildAuthorDescription(null, { ...ctx, bookCount: 5 })).toContain("5 книг");
    expect(buildAuthorDescription(null, { ...ctx, bookCount: 21 })).toContain("21 книга");
  });

  it("разные авторы с одинаковым счётчиком дают разные описания", () => {
    const a = buildAuthorDescription(null, { name: "Первый Автор", bookCount: 3 });
    const b = buildAuthorDescription(null, { name: "Второй Автор", bookCount: 3 });
    expect(a).not.toBe(b);
    expect(a).toContain("Первый Автор");
    expect(b).toContain("Второй Автор");
  });

  it("контекст без книг → прежний фолбэк", () => {
    expect(buildAuthorDescription(null, { name: "Пустой Автор", bookCount: 0 })).toContain(
      "Полная библиография, рейтинги книг и тир-листы автора на BookStrata",
    );
  });

  it("готовый текст в приоритете над контекстом", () => {
    expect(
      buildAuthorDescription("Авторский текст.", {
        name: "Кто-то",
        bookCount: 7,
        topBookTitles: ["Книга"],
      }),
    ).toBe("Авторский текст.");
  });

  it("длинные имя и названия обрезаются до ~155 символов по границе слова", () => {
    const result = buildAuthorDescription(null, {
      name: "Очень Длинное Имя Автора Которое Занимает Много Места",
      bookCount: 3,
      genres: ["фэнтези"],
      topBookTitles: ["Очень длинное название книги которое не влезет в описание целиком"],
    });
    expect(result.length).toBeLessThanOrEqual(156);
    expect(result.endsWith("…")).toBe(true);
    expect(result).toContain("Очень Длинное Имя");
  });
});
