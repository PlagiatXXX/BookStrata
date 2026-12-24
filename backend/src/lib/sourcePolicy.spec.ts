// backend/src/lib/sourcePolicy.spec.ts
// Политика источников (§2.3): список площадок совпадает с клиентским.
import { describe, expect, it } from "vitest";
import { sourceHost, sourcePolicyIssue } from "./sourcePolicy.js";

describe("sourcePolicyIssue", () => {
  it("официальные и издательские ссылки разрешены", () => {
    expect(sourcePolicyIssue("https://cdn.eksmo.ru/a.pdf")).toBeNull();
    expect(sourcePolicyIssue("https://azbooka.ru/books/kniga")).toBeNull();
  });

  it("агрегаторы, магазины и пиратские библиотеки запрещены", () => {
    expect(sourcePolicyIssue("https://ru.wikipedia.org/wiki/X")).toMatch(
      /Wikipedia/,
    );
    expect(sourcePolicyIssue("https://www.livelib.ru/book/1")).toMatch(
      /LiveLib/,
    );
    expect(sourcePolicyIssue("https://www.litres.ru/book/1")).toMatch(/ЛитРес/);
    expect(sourcePolicyIssue("https://www.ozon.ru/product/1")).toMatch(/Ozon/);
    expect(sourcePolicyIssue("https://flibusta.site/b/1")).toMatch(
      /пиратская библиотека/,
    );
  });

  it("невалидная ссылка не ломает проверку", () => {
    expect(sourceHost("eksmo.ru")).toBeNull();
    expect(sourcePolicyIssue("eksmo.ru")).toBeNull();
  });
});
