import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { getEditorialDraft, saveEditorialDraft, recordEditorialPublication } from "./editorialDraft.service.js";
import { editorialDraftBodySchema } from "./editorialDraft.schema.js";

const { db, transaction } = vi.hoisted(() => {
  const transaction = {
    $queryRaw: vi.fn(),
    book: { findUnique: vi.fn(), update: vi.fn() },
    bookCharacter: { deleteMany: vi.fn(), createMany: vi.fn() },
    bookEditorialDraft: { upsert: vi.fn(), delete: vi.fn() },
    bookEditorialPublication: { create: vi.fn() },
  };
  return { transaction, db: {
    $transaction: vi.fn(), book: { findUnique: vi.fn(), update: vi.fn() },
  } };
});
vi.mock("../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../characters/characters.service.js", () => ({
  getBookCharactersView: vi.fn(async () => [{
    characterId: 17, name: "Каштанка", aliases: ["Тётка"], role: "protagonist", traits: [],
    summary: "Собака", quote: null, relations: [{ targetCharacterId: 18, label: "Живёт у" }],
    otherBooks: [{ id: 9, title: "Другая книга" }],
  }]),
  replaceBookCharacters: vi.fn(), transferCharactersIfCanonEmpty: vi.fn(),
}));

const tx = transaction as unknown as Prisma.TransactionClient;
const now = new Date("2026-12-26T12:00:00Z");
const empty = { mergedIntoId: null, editorialDraft: null, editorialPublications: [] };
const legacy = {
  id: 10, title: "Каштанка", author: "Чехов", authorId: 8, publishedYear: 2021,
  isbn: "123", pageCount: 36, coverImageUrl: "/uploads/old.webp", tags: [],
  series: { id: 7, name: "Рассказы" }, seriesId: 7, seriesOrder: 1.5, seriesRole: "main",
  readingGuide: { short_hook: "Чей это дом?", not_recommended_for: "Чувствительным читателям" },
  readingProfile: { pace: 0, confidence: { pace: 0.8 }, source: "manual" },
  bookInsights: { questions: ["Что запомнилось?"] }, contextChain: [{ title: "Факт", text: "Текст" }],
  externalRatings: [{ platform: "LiveLib", score: 4, scale: 5, votes: 12 }],
  status: "published", mergedIntoId: null, likesCount: 77,
};
const payload = {
  schemaVersion: 1, book: { title: "", edition: { isbn: null } },
  cover: { coverImageUrl: "/uploads/new.webp", animatedCoverUrl: "/uploads/new.mp4#pos=20" },
  characters: [{ name: "Каштанка", privateAliases: ["Тётка"] }],
  locks: ["book.edition.isbn"], dictionary: [{ name: "Каштанка", originalName: null }],
  omissions: [{ path: "book.edition.isbn", reason: "edition_unknown", comment: "Уточнить", manual: true }],
  sources: [{ title: "Издатель", url: "https://example.org/book", fields: ["book.title"] }],
  decisions: [{ path: "book.title", action: "deferred", comment: "Дождаться ответа" }],
  progress: { passport: "in_progress", guide: "pending", dna: "processed", chain: "attention",
    insights: "not_applicable", characters: "in_progress", review: "pending" },
} as const;

function body(expectedVersion: number | string) {
  return editorialDraftBodySchema.parse({ expectedVersion, payload });
}

async function openCatalog() {
  db.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce(legacy);
  return getEditorialDraft(10);
}

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation(fn => fn(transaction));
  transaction.$queryRaw.mockResolvedValue([{ id: 10 }]);
  db.book.findUnique.mockReset().mockResolvedValue(empty);
  transaction.book.findUnique.mockReset().mockResolvedValue(empty);
  transaction.bookEditorialDraft.upsert.mockImplementation(({ create }) => ({ ...create, updatedAt: now }));
});

describe("Серверный черновик", () => {
  it.each([false, true])("переносит строковые рейтинги обеих групп вместе с URL (сериализация: %s)", async serialized => {
    const ratings = [
      { platform: "MyBook", score: "8,6", scale: "10", votes: "250", url: "https://example.org/score" },
      { platform: "Goodreads", score: 4, scale: 5, votes: 77 },
    ];
    db.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce({ ...legacy,
      externalRatings: serialized ? JSON.stringify(ratings) : ratings });
    expect((await getEditorialDraft(10)).payload.book.ratings).toEqual([
      { site: "MyBook", score: 8.6, scale: 10, count: 250, url: "https://example.org/score" },
      { site: "Goodreads", score: 4, scale: 5, count: 77 },
    ]);
  });

  it("строит начальную форму из существующих полей и связей без записи и выдуманных значений", async () => {
    db.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce(legacy);
    const result = await getEditorialDraft(10);
    expect(result).toMatchObject({ bookId: 10, version: expect.stringMatching(/^catalog:/), basePublicationVersion: null, updatedAt: null,
      payload: { schemaVersion: 1, cover: { coverImageUrl: "/uploads/old.webp" },
        book: { title: "Каштанка", authors: ["Чехов"], authorId: 8, edition: { isbn: "123", pages: 36, year: 2021 },
          series: { id: 7, number: 1.5, name: "Рассказы" }, ratings: [{ site: "LiveLib", score: 4, count: 12 }] },
        guide: legacy.readingGuide, dna: { pace: { value: 0 } }, contextChain: legacy.contextChain,
        insights: legacy.bookInsights, progress: { passport: "pending", review: "pending" },
        characters: [{ key: "17", characterId: 17, name: "Каштанка", description: "Собака",
          relations: [{ to: "18", label: "Живёт у" }] }],
      } });
    expect(result.payload.book.firstYear).toBeUndefined();
    expect(result.payload.dna?.scope).toBeUndefined();
    expect(result.payload.characters?.[0]).not.toHaveProperty("otherBooks");
    expect(result.payload.book).not.toHaveProperty("likesCount");
    expect(Object.keys(result.payload.progress)).toHaveLength(7);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each([false, true])('не переносит внутренний анализ каталога в публичное поле черновика: опубликован = %s', async published => {
    db.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce({ ...legacy,
      readingProfile: { ...legacy.readingProfile, analysis: 'Текст анализа', ...(published ? { analysisPublic: true } : {}) },
    });
    const { payload } = await getEditorialDraft(10);
    expect(payload.dna?.pace?.value).toBe(0);
    expect(payload.dna?.analysis).toBe(published ? 'Текст анализа' : undefined);
    expect(payload.dna?.analysisPublic).toBe(published ? true : undefined);
  });

  it("отклоняет первое сохранение после правки карточки через прежнюю админку", async () => {
    const opened = await openCatalog();
    transaction.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce({ ...legacy, title: "Другая редакция" });
    await expect(saveEditorialDraft(10, 42, body(opened.version))).rejects.toMatchObject({ statusCode: 409 });
    expect(transaction.bookEditorialDraft.upsert).not.toHaveBeenCalled();
  });

  it("отличает правку персонажей без обновления строки книги", async () => {
    const opened = await openCatalog();
    transaction.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce(legacy);
    const { getBookCharactersView } = await import("../characters/characters.service.js");
    vi.mocked(getBookCharactersView).mockResolvedValueOnce([]);
    await expect(saveEditorialDraft(10, 42, body(opened.version))).rejects.toMatchObject({ statusCode: 409 });
  });

  it("сохраняет неполную форму одной записью и открывает её с замками, решениями и прогрессом", async () => {
    const opened = await openCatalog();
    transaction.book.findUnique.mockResolvedValueOnce(empty).mockResolvedValueOnce({ ...legacy, likesCount: 120 });
    const result = await saveEditorialDraft(10, 42, body(opened.version));
    expect(result).toMatchObject({ bookId: 10, version: 1, updatedById: 42, payload });
    expect(transaction.bookEditorialDraft.upsert).toHaveBeenCalledTimes(1);
    const saved = transaction.bookEditorialDraft.upsert.mock.calls[0]![0].create;
    expect(saved).toMatchObject({ schemaVersion: 1, basePublicationVersion: null, updatedById: 42, payload });
    expect(saved.coverKeys).toEqual(["/uploads/new.webp", "/uploads/new.mp4"]);
    db.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { ...saved, updatedAt: now } });
    expect(await getEditorialDraft(10)).toEqual(result);
    expect(db.book.update).not.toHaveBeenCalled();
    expect(transaction.book.update).not.toHaveBeenCalled();
    expect(transaction.bookCharacter.deleteMany).not.toHaveBeenCalled();
    expect(transaction.bookCharacter.createMany).not.toHaveBeenCalled();
    expect(transaction.bookEditorialPublication.create).not.toHaveBeenCalled();
  });

  it("блокирует книгу до сравнения версии, отвергает повторное первое сохранение", async () => {
    const opened = await openCatalog();
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { version: 1, schemaVersion: 1, basePublicationVersion: null } });
    await expect(saveEditorialDraft(10, 42, body(opened.version))).rejects.toMatchObject({ statusCode: 409 });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(transaction.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(transaction.book.findUnique.mock.invocationCallOrder[0]!);
    expect(transaction.bookEditorialDraft.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["P2034", undefined], ["P2010", "40001"], ["P2010", "40P01"],
  ])("при конфликте транзакции %s/%s возвращает версию после отката", async (code, sqlState) => {
    db.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("Конфликт записи", {
      code: code!, clientVersion: Prisma.prismaVersion.client, meta: { code: sqlState },
    }));
    db.book.findUnique.mockResolvedValueOnce({ ...empty, editorialDraft: { version: 5, schemaVersion: 1, payload } });
    await expect(saveEditorialDraft(10, 42, body(4))).rejects.toMatchObject({ statusCode: 409, details: { currentVersion: 5 } });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("не выдаёт ошибку SQL за конфликт версий", async () => {
    const error = new Prisma.PrismaClientKnownRequestError("Ошибка запроса", {
      code: "P2010", clientVersion: Prisma.prismaVersion.client, meta: { code: "42703" },
    });
    db.$transaction.mockRejectedValueOnce(error);
    await expect(saveEditorialDraft(10, 42, body(4))).rejects.toBe(error);
  });

  it("продолжает последнюю публикацию без сброса версии и без изменения истории", async () => {
    const publication = { version: 8, schemaVersion: 1, snapshot: payload, publishedAt: now, publishedById: 5 };
    db.book.findUnique.mockResolvedValue({ ...empty, editorialPublications: [publication] });
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialPublications: [publication] });
    expect(await getEditorialDraft(10)).toMatchObject({ version: 8, basePublicationVersion: 8, payload });
    await expect(saveEditorialDraft(10, 42, body(7))).rejects.toMatchObject({ statusCode: 409 });
    const saved = await saveEditorialDraft(10, 42, body(8));
    expect(saved).toMatchObject({ version: 9, basePublicationVersion: 8, updatedById: 42 });
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialPublications: [publication],
      editorialDraft: { ...saved, schemaVersion: 1, updatedAt: now } });
    await saveEditorialDraft(10, 5, body(9));
    expect(transaction.bookEditorialDraft.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { bookId: 10 }, update: expect.objectContaining({ version: 10, updatedById: 5, payload }),
    }));
    expect(transaction.bookEditorialPublication.create).not.toHaveBeenCalled();
  });

  it("записывает принятый снимок с решениями в транзакции публикации, затем убирает черновик", async () => {
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { version: 4, schemaVersion: 1, basePublicationVersion: null } });
    const accepted = { ...body(4).payload, book: { title: "Уточнено перед публикацией" } };
    await recordEditorialPublication(tx, 10, 42, { expectedVersion: 4, payload: accepted });
    expect(transaction.bookEditorialPublication.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      bookId: 10, version: 5, schemaVersion: 1, publishedById: 42, snapshot: accepted,
    }) });
    expect(transaction.bookEditorialDraft.delete).toHaveBeenCalledWith({ where: { bookId: 10 } });
    expect(db.$transaction).not.toHaveBeenCalled();
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialPublications: [{ version: 5 }] });
    await expect(recordEditorialPublication(tx, 10, 42, body(4))).rejects.toMatchObject({ statusCode: 409 });
    expect(transaction.bookEditorialPublication.create).toHaveBeenCalledTimes(1);
  });

  it("не удаляет черновик при ошибке добавления записи истории", async () => {
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { version: 2, schemaVersion: 1, basePublicationVersion: null } });
    transaction.bookEditorialPublication.create.mockRejectedValueOnce(new Error("Ошибка записи"));
    await expect(recordEditorialPublication(tx, 10, 42, body(2))).rejects.toThrow("Ошибка записи");
    expect(transaction.bookEditorialDraft.delete).not.toHaveBeenCalled();
  });

  it("не создаёт черновик для отсутствующей или объединённой книги", async () => {
    db.book.findUnique.mockResolvedValueOnce({ ...empty, mergedIntoId: 7 });
    await expect(getEditorialDraft(10)).rejects.toMatchObject({ statusCode: 409 });
    transaction.book.findUnique.mockResolvedValueOnce(null);
    await expect(saveEditorialDraft(10, 42, body(1))).rejects.toMatchObject({ statusCode: 404 });
    expect(transaction.bookEditorialDraft.upsert).not.toHaveBeenCalled();
  });

  it("не затирает неизвестную версию формата", async () => {
    db.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { schemaVersion: 2, version: 3, basePublicationVersion: null, payload } });
    transaction.book.findUnique.mockResolvedValue({ ...empty, editorialDraft: { schemaVersion: 2, version: 3, basePublicationVersion: null } });
    await expect(getEditorialDraft(10)).rejects.toMatchObject({ statusCode: 409 });
    await expect(saveEditorialDraft(10, 42, body(3))).rejects.toMatchObject({ statusCode: 409 });
    expect(transaction.bookEditorialDraft.upsert).not.toHaveBeenCalled();
  });
});

describe("Документ черновика", () => {
  const id = "10";
  const alerts: string[] = [];
  const axis = { value: null, level: "insufficient", reason: "Нет данных", sources: [] };
  const guide = { short_hook: "О чём книга?", howToRead: null, likes: [], friction: [], before: [] };
  const card = [
    { id, alerts, sources: [], book: {
      title: "Рассказ", authors: ["Автор"], originalTitle: null, series: null, firstYear: null,
      serialYears: null, firstVolumeYear: null, contents: [], genre: null, genreReason: null, tags: [], description: null,
      edition: { format: "print", publisher: null, year: null, isbn: null, pages: null, age: null,
        translators: [], illustrators: [], compilers: [] }, ratings: [], service: {
        representation: { status: "unknown", note: "Неизвестно", refs: [] },
        restrictionsRU: { status: "unverified", note: "Нет данных", refs: [] },
      },
    } },
    { id, alerts, guide, sources: [] },
    { id, alerts, dna: { analysis: null, storyFocus: axis, emotionalWeight: axis, pace: axis, darkness: axis, scope: axis, complexity: axis } },
    { id, alerts, contextChain: [] },
    { id, alerts, insights: { terms: [], frameworks: [], practices: [], evidence: null, questions: [] }, sources: [] },
    { id, alerts, characters: [] },
  ];
  const snapshot = { id, revision: "r5", coverPage: "https://example.org/edition", focus: ["guide.before"], card };
  const report = { id, revision: "r5", alerts, review: [{ section: "guide", status: "verified", checked: snapshot.focus, issues: [] }] };

  it("сохраняет отдельную версию снимка №7, но отклоняет отчёт другой ревизии", () => {
    const data = { expectedVersion: 2, payload: { ...payload, reviews: [{ snapshot, report }] } };
    expect(editorialDraftBodySchema.parse(data)).toEqual(data);
    expect(editorialDraftBodySchema.safeParse({ ...data, payload: { ...payload,
      reviews: [{ snapshot, report: { ...report, revision: "r4" } }],
    } }).success).toBe(false);
  });

  it("отклоняет снимок другой книги до записи", async () => {
    const input = editorialDraftBodySchema.parse({ expectedVersion: 1, payload: { ...payload, reviews: [{ snapshot }] } });
    await expect(saveEditorialDraft(12, 42, input)).rejects.toMatchObject({ statusCode: 400 });
    expect(transaction.bookEditorialDraft.upsert).not.toHaveBeenCalled();
  });

  it.each([
    { schemaVersion: 2 }, { progress: { passport: "processed" } },
    { progress: { ...payload.progress, guide: "published" } },
    { book: { edition: { unknown: true } } }, { characters: [{ name: "X", secret: true }] },
    { cover: { ogImageUrl: "data:image/png;base64,123" } }, { cover: { animatedCoverUrl: "//example.org/video" } },
    { sources: [{ url: "javascript:alert(0)" }] }, { sources: [{ url: "https://example.org", html: "Страница" }] },
    { reviews: [{ snapshot: { id: "10", revision: "a" } }] }, { locks: ["__proto__.a"] },
  ])("отклоняет недопустимые поля и неполные служебные структуры %#", patch => {
    const result = editorialDraftBodySchema.safeParse({ expectedVersion: 1, payload: { ...payload, ...patch } });
    expect(result.success).toBe(false);
  });
});
