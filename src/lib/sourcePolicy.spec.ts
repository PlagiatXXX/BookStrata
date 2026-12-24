// src/lib/sourcePolicy.spec.ts
// Политика источников (§2.3): что можно публиковать, а что только для поиска.
import { describe, expect, it } from "vitest";
import { sourceHost, sourcePolicyIssue } from "./sourcePolicy";

describe("sourceHost", () => {
  it("достаёт хост без www и без пути", () => {
    expect(sourceHost("https://www.eksmo.ru/book/123")).toBe("eksmo.ru");
    expect(sourceHost("http://Livelib.ru/author/1")).toBe("livelib.ru");
  });

  it("не падает на пустой и невалидной ссылке", () => {
    expect(sourceHost("")).toBeNull();
    expect(sourceHost("eksmo.ru/a.pdf")).toBeNull();
  });
});

describe("sourcePolicyIssue", () => {
  it("официальные и издательские ссылки разрешены", () => {
    expect(
      sourcePolicyIssue("https://cdn.eksmo.ru/v2/ITD/PDF/a.pdf"),
    ).toBeNull();
    expect(sourcePolicyIssue("https://azbooka.ru/books/kniga")).toBeNull();
    expect(sourcePolicyIssue("https://example.com/interview")).toBeNull();
  });

  it("агрегаторы и магазины помечаются как непригодные для публикации", () => {
    expect(sourcePolicyIssue("https://ru.wikipedia.org/wiki/Книга")).toMatch(
      /Wikipedia/,
    );
    expect(sourcePolicyIssue("https://www.livelib.ru/book/1")).toMatch(
      /LiveLib/,
    );
    expect(sourcePolicyIssue("https://www.litres.ru/book/1")).toMatch(
      /ЛитРес/,
    );
    expect(sourcePolicyIssue("https://www.goodreads.com/book/1")).toMatch(
      /Goodreads/,
    );
    expect(sourcePolicyIssue("https://www.ozon.ru/product/1")).toMatch(/Ozon/);
  });

  it("пиратские библиотеки запрещены", () => {
    expect(sourcePolicyIssue("https://flibusta.site/b/1")).toMatch(
      /пиратская библиотека/,
    );
  });

  it("сообщение объясняет, что делать", () => {
    expect(sourcePolicyIssue("https://ru.wikipedia.org/wiki/X")).toContain(
      "официальную ссылку",
    );
  });
});
