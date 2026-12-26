import { describe, expect, it } from "vitest";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { validateInput } from "../../../../shared/editorial/validate";
import { buildInput } from "./buildInput";
import { draftFixture } from "./fixtures.test-utils";

const coverPage = "https://example.org/edition";
const material = { title: "Текст", url: "https://example.org/text", scope: "Главы 1–3" };
const work = {
  title: "Новая редакция", authors: ["А. Автор"], originalTitle: "New Edition",
  series: { name: "Леса", type: "Цикл", number: 0.5 },
  genre: "Проза", tags: ["лес"], description: "Описание после ручной правки.",
};
const edition = {
  format: "print" as const, publisher: "Издатель", year: 2023, pages: 102,
  isbn: "9781234567890", age: null, translators: ["И. Переводчик"], illustrators: [], compilers: [],
};
const guide = {
  short_hook: "Как найти дорогу домой?", howToRead: null, before: ["Начните с пролога."],
  likes: [{ preference: "Нравится проза", reason: "Рассказ от первого лица" }], friction: [],
};
const fact = {
  title: "Эпиграф", icon: "format_quote", quoteKind: "epigraph", text: "Здесь шумел лес.",
  sources: [{ title: "Текст", url: material.url, place: "С. 5" }],
};

function form(): EditorialPayload {
  return {
    ...draftFixture().payload,
    book: {
      ...work, edition, authorIds: [12], series: { ...work.series, id: 3, originalName: "Forests", role: "main" },
      slug: "internal-slug", unofficialTitle: true,
      service: { representation: { refs: ["s1"], note: "Служебное заключение" } },
    },
    cover: { coverPage, coverImageUrl: "/uploads/internal-image.jpg" },
    notes: ["Сверить обложку по изданию 2023 года.", "  "],
    alerts: { passport: ["Служебное предупреждение"] },
    dictionary: [{ name: "Том", originalName: "Tom", aliases: ["Томми", "Тётка"], note: "Служебное поле" }],
    characters: [{ name: "Каштанка", aliases: ["Каштаночка"], privateAliases: ["Тётка"] }],
    sources: [
      { ...material, status: "read", fields: ["edition.pages"], note: "Служебное уточнение" },
      { title: "Книга", url: "https://example.org/found", status: "found", scope: null },
      { ...material, id: "s1", url: "https://example.org/internal-ref" },
      { ...material, fields: ["service.restrictionsRU"], url: "https://example.org/internal-field" },
      { ...material, step: "review", url: "https://example.org/internal-review" },
    ],
    guide: { ...guide, reading_pace: "Старый темп" },
    contextChain: [{ ...fact, sources: [{ ...fact.sources[0], note: "Служебное поле источника" }] }],
  };
}

describe("buildInput", () => {
  it("передаёт причину отсутствия реплики у героя без поля quote и исключает удалённую строку", () => {
    const data = draftFixture().payload;
    data.omissions = [{ path: "characters[0].quote", reason: "other", comment: "Не говорит" }];
    expect(JSON.stringify(buildInput(6, 10, data).notes)).toContain("Не говорит");
    data.characters = [];
    expect(JSON.stringify(buildInput(6, 10, data).notes)).not.toContain("Не говорит");
  });
  it("передаёт причину для отсутствующего года как для null, исключает произвольный путь и заполненное поле", () => {
    const data = form();
    data.omissions = [
      { path: "book.firstYear", reason: "insufficient_materials", comment: "Год неизвестен" },
      { path: "book.unknown", reason: "other", comment: "Лишнее" },
    ];
    for (const firstYear of [undefined, null, 1900]) {
      if (firstYear === undefined) delete data.book.firstYear;
      else data.book.firstYear = firstYear;
      const text = JSON.stringify(buildInput(2, 1, data).notes);
      expect(text.includes("Год неизвестен")).toBe(firstYear == null);
      expect(text).not.toContain("Лишнее");
    }
  });
  it.each([1, 2, 3, 4, 5, 6] as const)("№%i: передаёт только контекст книги и безопасные имена", step => {
    const data = form();
    const input = buildInput(step, 42, data);
    expect(validateInput(step, input)).toEqual([]);
    expect(input.id).toBe("42");
    expect(input.notes).toContain("Сверить обложку по изданию 2023 года.");
    const text = JSON.stringify(input);
    expect(text).toContain("Том — Tom");
    expect(text).toContain("Томми");
    expect(text).toContain("Каштаночка");
    expect(text).toContain("Каштанка");
    expect(text).toMatch(/неофициальное/i);
    expect(text).not.toMatch(/privateAliases|Тётка|Служебное|internal-|Старый темп|authorIds|locks|progress/);
  });

  it("№1: даёт адреса без выводов, выбранный ISBN, жанр и совпадения каталога без ID", () => {
    const input = buildInput(1, 42, form());
    expect(input).toEqual({
      id: "42", title: work.title, authors: work.authors, isbn: edition.isbn, coverPage,
      genres: ["Проза"], materials: [material.url, "https://example.org/found"], notes: expect.any(Array),
    });
    expect(JSON.stringify(input.notes)).toContain("А. Автор");
    expect(JSON.stringify(input.notes)).toContain("Леса — Forests");
  });

  it("№2: берёт текущие поля формы и только материалы с известным охватом", () => {
    const data = form();
    data.book.description = "Несохранённое описание.";
    data.sources?.push({ ...material, step: "guide", title: "Гид", url: "https://example.org/guide" });
    expect(buildInput(2, 42, data)).toEqual({
      id: "42", work: { ...work, description: "Несохранённое описание." }, edition,
      materials: [material, { ...material, title: "Гид", url: "https://example.org/guide" }], notes: expect.any(Array),
    });
  });

  it("№3: добавляет состав сборника и исправленный гид, не переносит факты", () => {
    const data = form();
    data.book.contents = [{ title: "Весна", year: 1903 }, { title: "Осень", year: null }];
    data.guide = { ...guide, howToRead: "Две самостоятельные части." };
    const input = buildInput(3, 42, data);
    expect(input.guide).toEqual(data.guide);
    expect(input).not.toHaveProperty("usedFacts");
    expect(input.work).toEqual(work);
    expect(input.notes).toEqual(expect.arrayContaining([expect.stringMatching(/Весна.*1903/), expect.stringContaining("Осень")]));
    expect(JSON.stringify(input.notes)).not.toMatch(/null|undefined/);
    expect(data.notes).toHaveLength(2);
  });

  it.each([4, 5, 6] as const)("№%i: добавляет гид и принятые факты с публичными полями источника", step => {
    const data = form();
    expect(buildInput(step, 42, data)).toMatchObject({ guide, usedFacts: [fact] });
    data.contextChain = [];
    expect(buildInput(step, 42, data).usedFacts).toEqual([]);
  });

  it("учитывает пояснения только к текущим пустым полям, в том числе в списках и осях ДНК", () => {
    const data = form();
    data.omissions = [
      { path: "book.edition.age", reason: "not_confirmed", comment: "Нет маркировки", manual: true },
      { path: "guide.friction", reason: "other", comment: "Обсудить позже" },
      { path: "characters[0].quote", reason: "source_unavailable", comment: "Текст недоступен" },
      { path: "characters[1].quote", reason: "other", comment: "Удалённый герой" },
      { path: "characters[0].privateAliases", reason: "other", comment: "Закрытые имена" },
      { path: "book.service.restrictionsRU", reason: "other", comment: "Закрытые сведения" },
    ];
    data.characters = [{ name: "Том", quote: null, privateAliases: [] }];
    data.dna = { complexity: { value: null, reason: "Не изучен перевод" } };
    const notes = () => JSON.stringify(buildInput(6, 42, data).notes);
    expect(notes()).toMatch(/book\.edition\.age.*Нет маркировки/);
    expect(notes()).toMatch(/guide\.friction.*Обсудить позже/);
    expect(notes()).toMatch(/characters\[0\]\.quote.*Текст недоступен/);
    expect(notes()).toMatch(/dna\.complexity\.value.*Не изучен перевод/);
    expect(notes()).not.toMatch(/Удалённый герой|Закрытые/);

    data.book.edition = { ...edition, age: "12+" };
    data.guide = { ...guide, friction: guide.likes };
    data.characters[0].quote = { text: "Теперь есть реплика" };
    data.dna.complexity!.value = 0;
    expect(notes()).not.toMatch(/Нет маркировки|Обсудить позже|Текст недоступен|Не изучен перевод/);
  });

  it("не подставляет обложку, печатный формат или источник и оставляет ошибки для validateInput", () => {
    const data = draftFixture().payload;
    data.cover = { coverImageUrl: "https://example.org/image.jpg" };
    data.book.edition = { pages: 300 };
    data.sources = [{ title: "Аннотация", url: material.url }];
    const passport = buildInput(1, 10, data);
    expect(validateInput(1, passport)).not.toEqual([]);
    const dna = buildInput(3, 10, data);
    expect(dna.edition).toMatchObject({ format: null, pages: 300 });
    expect(dna.materials).toEqual([]);
    expect(validateInput(3, dna)).not.toEqual([]);
  });

  it("при первом запросе фактов передаёт неизвестные значения как null и пустые списки", () => {
    const { payload } = draftFixture();
    payload.characters = [];
    payload.omissions = [{ path: "book.edition", reason: "edition_unknown", manual: true }];
    const input = buildInput(4, 10, payload);
    expect(input.notes).toEqual([expect.stringContaining("book.edition")]);
    expect(input.guide).toEqual({ short_hook: null, howToRead: null, likes: [], friction: [], before: [] });
    expect(input.usedFacts).toEqual([]);
    expect(validateInput(4, input)).toEqual([]);
  });
});
