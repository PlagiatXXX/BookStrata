import { describe, it, expect, vi, beforeEach } from "vitest";

const characterMocks = vi.hoisted(() => ({
  getBookCharactersView: vi.fn().mockResolvedValue([]),
}));

const readingVotesMocks = vi.hoisted(() => ({
  syncBookReadingVotes: vi.fn().mockResolvedValue(undefined),
  getReadingStatusCounts: vi.fn().mockResolvedValue({
    wantToRead: 0,
    reading: 0,
    read: 0,
  }),
}));

vi.mock("../characters/characters.service.js", () => ({
  getBookCharactersView: characterMocks.getBookCharactersView,
}));

vi.mock("./bookReadingVotes.service.js", () => ({
  syncBookReadingVotes: readingVotesMocks.syncBookReadingVotes,
  getReadingStatusCounts: readingVotesMocks.getReadingStatusCounts,
}));

const similarMocks = vi.hoisted(() => ({
  getSimilarBooks: vi.fn().mockResolvedValue({ cards: [], hidden: false }),
}));

const authorBooksMocks = vi.hoisted(() => ({
  getOtherBooksByAuthor: vi.fn().mockResolvedValue({ cards: [], total: 0 }),
}));

vi.mock("./similarBooks.service.js", () => ({
  getSimilarBooks: similarMocks.getSimilarBooks,
}));

vi.mock("./authorBooks.service.js", () => ({
  getOtherBooksByAuthor: authorBooksMocks.getOtherBooksByAuthor,
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    book: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    collection: { findMany: vi.fn() },
    celebrity: { findMany: vi.fn() },
    bookComment: { findMany: vi.fn(), count: vi.fn() },
    bookLike: { findUnique: vi.fn() },
    bookStatus: { findMany: vi.fn() },
    bookRating: { findMany: vi.fn() },
    bookSlugHistory: { findUnique: vi.fn() },
    readingDna: { findUnique: vi.fn() },
    tierList: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  },
}));

import { prisma } from "../../lib/prisma.js";
import { getBookPageData, type BookPageData } from "./bookPage.service.js";

/** Сужает объединённый тип (данные | redirect) до данных — для проверок полей. */
function asBookPage(
  page: BookPageData | { redirectTo: string } | null,
): BookPageData {
  if (!page || "redirectTo" in page) {
    throw new Error("expected BookPageData, got redirect");
  }
  return page;
}

const publishedBook = {
  id: 1,
  slug: "voyna-i-mir",
  title: "Война и мир",
  author: "Лев Толстой",
  authorId: 10,
  coverImageUrl: "/cover.jpg",
  animatedCoverUrl: "/animated.mp4",
  description: "Роман-эпопея",
  genre: "Классика",
  tags: ["роман", "война"],
  status: "published",
  rating: 9.1,
  likesCount: 5,
  pageCount: 512,
  contextChain: [{ icon: "📖", title: "Факт", text: "Текст" }],
  authorRel: { id: 10, name: "Лев Толстой", slug: "lev-tolstoy" },
};

const draftBook = {
  ...publishedBook,
  id: 2,
  slug: "draft-book",
  status: "draft",
};

describe("getBookPageData", () => {
  beforeEach(() => {
    similarMocks.getSimilarBooks.mockReset();
    similarMocks.getSimilarBooks.mockResolvedValue({ cards: [], hidden: false });
    authorBooksMocks.getOtherBooksByAuthor.mockReset();
    authorBooksMocks.getOtherBooksByAuthor.mockResolvedValue({ cards: [], total: 0 });
    (prisma.bookStatus.findMany as any).mockResolvedValue([]);
    (prisma.bookRating.findMany as any).mockResolvedValue([]);
    vi.clearAllMocks();
    characterMocks.getBookCharactersView.mockReset();
    characterMocks.getBookCharactersView.mockResolvedValue([]);
    readingVotesMocks.syncBookReadingVotes.mockReset();
    readingVotesMocks.syncBookReadingVotes.mockResolvedValue(undefined);
    readingVotesMocks.getReadingStatusCounts.mockReset();
    readingVotesMocks.getReadingStatusCounts.mockResolvedValue({
      wantToRead: 0,
      reading: 0,
      read: 0,
    });
  });

  it('отдаёт публичные реквизиты и скрывает внутренний анализ старых профилей', async () => {
    const editorialInfo = { originalTitle: 'War and Peace', unofficialTitle: true, alternateTitles: ['Мир'], edition: { year: 2026 } };
    vi.mocked(prisma.book.findUnique).mockResolvedValue({ ...publishedBook, editorialInfo,
      authors: [{ position: 1, author: { slug: 'second' } }],
      readingProfile: { analysis: 'секрет', storyFocus: 80 }, editorialDraft: { notes: ['секрет'] } } as never);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);
    for (const d of [prisma.collection, prisma.celebrity, prisma.book, prisma.bookComment]) vi.mocked(d.findMany).mockResolvedValue([]);
    vi.mocked(prisma.bookComment.count).mockResolvedValue(0);
    const page = asBookPage(await getBookPageData('voyna-i-mir'));
    expect(page.book).toMatchObject({ editorialInfo, authorLinks: [{ position: 1, slug: 'second' }] });
    expect(JSON.stringify(page)).not.toContain('секрет');
  });

  it.each([false, true])('отдаёт анализ только с отметкой редакционной публикации: %s', async published => {
    const readingProfile = { storyFocus: 40, emotionalWeight: 80, pace: 35, darkness: 85, scope: 45, complexity: 30,
      source: 'manual', analysis: 'Текст анализа', knowledgeSource: 'annotation_only',
      ...(published ? { analysisPublic: true } : {}) };
    vi.mocked(prisma.book.findUnique).mockResolvedValue({ ...publishedBook, readingProfile } as never);
    vi.mocked(prisma.$queryRaw).mockResolvedValue([]);
    for (const d of [prisma.collection, prisma.celebrity, prisma.book, prisma.bookComment]) vi.mocked(d.findMany).mockResolvedValue([]);
    vi.mocked(prisma.bookComment.count).mockResolvedValue(0);
    const { book } = asBookPage(await getBookPageData('voyna-i-mir'));
    expect(book.readingProfile).toMatchObject({ storyFocus: 40 });
    expect(book.readingProfile?.analysis).toBe(published ? 'Текст анализа' : undefined);
    expect(book.readingProfile).not.toHaveProperty('analysisPublic');
    expect(book.readingProfile).not.toHaveProperty('knowledgeSource');
  });

  it("возвращает null, если книга не найдена", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(null);
    expect(await getBookPageData("net-takoy", 1)).toBeNull();
    expect(characterMocks.getBookCharactersView).not.toHaveBeenCalled();
  });

  it("возвращает null для draft-книги (404 на роуте)", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(draftBook);
    expect(await getBookPageData("draft-book", 1)).toBeNull();
    expect(characterMocks.getBookCharactersView).not.toHaveBeenCalled();
  });

  it("readingStatusCounts: синхронизирует накопительные голоса и возвращает счётчики", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    readingVotesMocks.getReadingStatusCounts.mockResolvedValueOnce({
      wantToRead: 3,
      reading: 2,
      read: 7,
    });

    const page = await getBookPageData("voyna-i-mir");

    expect(readingVotesMocks.syncBookReadingVotes).toHaveBeenCalledWith(1, {
      title: "Война и мир",
      author: "Лев Толстой",
    });
    expect(readingVotesMocks.getReadingStatusCounts).toHaveBeenCalledWith(1);
    expect(asBookPage(page).book.readingStatusCounts).toEqual({
      wantToRead: 3,
      reading: 2,
      read: 7,
    });
  });

  it("собирает tierLists/collections/celebrities только публичные", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    // Тир-листы матчатся по названию+автору через $queryRaw (решение 17.08)
    (prisma.$queryRaw as any).mockResolvedValue([
      {
        id: "t1",
        slug: "t-1",
        title: "Лист",
        isPublic: true,
        likesCount: 5,
        coverImageUrl: "/tl-cover.jpg",
        publishedAt: new Date("2026-12-24T10:00:00.000Z"),
        authorUsername: "reader",
        tierTitle: "Шедевр",
        tierColor: "#FF6B6B",
        booksCount: 12,
      },
      {
        id: "t2",
        slug: "t-2",
        title: "Без ряда",
        isPublic: true,
        likesCount: 1,
        coverImageUrl: null,
        publishedAt: null,
        authorUsername: "other",
        tierTitle: null,
        tierColor: null,
        booksCount: 3,
      },
    ]);
    const collection = {
      slug: "col-5", title: "Подборка", type: "literary", categoryId: null,
      coverImageUrl: "/collection.jpg", _count: { catalogBooks: 12 },
    };
    (prisma.collection.findMany as any).mockResolvedValue([
      { ...collection, id: 1, tags: [], createdAt: new Date("2026-05-01") },
      { ...collection, id: 2, tags: [" Роман ", "роман"], createdAt: new Date("2026-02-01") },
      { ...collection, id: 3, tags: ["война"], createdAt: new Date("2026-03-01") },
      { ...collection, id: 5, tags: ["война"], categoryId: "classics", createdAt: new Date("2026-01-01") },
    ]);
    (prisma.celebrity.findMany as any).mockResolvedValue([
      { id: 7, slug: "cel-7", name: "Знаменитость" },
    ]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    (prisma.bookLike.findUnique as any).mockResolvedValue(null);

    const page = asBookPage(await getBookPageData("voyna-i-mir", 1));

    expect(page.tierLists).toHaveLength(2);
    expect(page.tierLists[0]).toMatchObject({
      id: "t1",
      title: "Лист",
      authorUsername: "reader",
      likesCount: 5,
      booksCount: 12,
      publishedAt: "2026-12-24T10:00:00.000Z",
      coverImageUrl: "/tl-cover.jpg",
      bookTier: { title: "Шедевр", color: "#FF6B6B" },
    });
    expect(page.tierLists[0]).not.toHaveProperty("tiers");
    // Книга без ряда в публичном списке: нейтральный бейдж, а не выдуманный тир
    expect(page.tierLists[1]?.bookTier).toBeNull();
    expect(page.tierLists[1]?.coverImageUrl).toBeNull();
    expect(prisma.tierList.findMany).not.toHaveBeenCalled();
    expect(page.collections.map((c) => c.id)).toEqual([5, 3, 2, 1]);
    expect(page.collections[0]).toEqual({
      id: 5, slug: "col-5", title: "Подборка", type: "literary",
      coverImageUrl: "/collection.jpg", booksCount: 12,
    });
    expect(prisma.celebrity.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { isPublished: true, catalogBooks: { some: { bookId: 1 } } },
      orderBy: { order: "asc" },
      select: expect.objectContaining({ photoUrl: true, category: true }),
    }));
    expect(page.celebrities).toHaveLength(1);
    expect(page.book.animatedCoverUrl).toBe("/animated.mp4");
    expect(page.book.pageCount).toBe(512);
    // Фильтры видимости в where
    expect(
      (prisma.collection.findMany as any).mock.calls[0][0].where.isPublished,
    ).toBe(true);
    expect(
      (prisma.celebrity.findMany as any).mock.calls[0][0].where.isPublished,
    ).toBe(true);
    expect(
      (prisma.collection.findMany as any).mock.calls[0][0].where.catalogBooks
        .some.bookId,
    ).toBe(1);
    // SQL-запрос тир-листов: только публичные + нормализованные title/author книги
    const sqlCall = (prisma.$queryRaw as any).mock.calls[0];
    const sql = sqlCall[0].join(" ");
    expect(sql).toContain("FROM tier_lists tl");
    expect(sql).toContain("tl.is_public = true");
    expect(sql).toContain("DISTINCT ON (tl.id)");
    expect(sql).toContain("LEFT JOIN \"Tier\" t");
    expect(sql).toContain(
      "ORDER BY COALESCE(matched.\"publishedAt\", matched.\"createdAt\") DESC",
    );
    expect(sql).toContain("regexp_replace");
    // Нормализованные значения title/author передаются параметрами
    expect(sqlCall).toContain("война и мир");
    expect(sqlCall).toContain("лев толстой");
  });

  it("similarBooks: передаёт книгу и читателя в §8-модуль и отдаёт его карточки", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    similarMocks.getSimilarBooks.mockResolvedValue({
      hidden: false,
      cards: [
        {
          id: 7,
          slug: "pohozhaya",
          title: "Похожая",
          author: "Другой",
          coverImageUrl: null,
          genre: "Классика",
          tags: ["роман"],
          rating: null,
          publishedYear: null,
          matchScore: 63,
          commonTags: ["роман"],
          isRead: false,
        },
      ],
    });

    const page = await getBookPageData("voyna-i-mir", 42);

    expect(similarMocks.getSimilarBooks).toHaveBeenCalledWith({
      bookId: 1,
      authorId: 10,
      author: "Лев Толстой",
      genre: "Классика",
      tags: ["роман", "война"],
      seriesId: null,
      userId: 42,
      dnaMood: null,
    });
    expect(asBookPage(page).similarBooks).toHaveLength(1);
    expect(asBookPage(page).similarBooks[0]).toMatchObject({
      slug: "pohozhaya",
      matchScore: 63,
      commonTags: ["роман"],
    });
  });

  it("otherBooksByAuthor: передаёт автора и читателя в §7-модуль и отдаёт total", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    authorBooksMocks.getOtherBooksByAuthor.mockResolvedValue({
      total: 6,
      cards: [
        {
          id: 11,
          slug: "anna-karenina",
          title: "Анна Каренина",
          author: "Лев Толстой",
          coverImageUrl: null,
          genre: "Классика",
          tags: [],
          rating: null,
          publishedYear: null,
          matchScore: null,
          shelfStatus: "want_to_read",
          isSeriesContinuation: false,
        },
      ],
    });

    const page = await getBookPageData("voyna-i-mir", 42);

    expect(authorBooksMocks.getOtherBooksByAuthor).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: 1,
        authorId: 10,
        author: "Лев Толстой",
        seriesId: null,
        userId: 42,
      }),
    );
    expect(asBookPage(page).otherBooksByAuthor).toHaveLength(1);
    expect(asBookPage(page).otherBooksByAuthorTotal).toBe(6);
  });

  it("comments: 10 первых, total из count, автор с username/avatarUrl", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([
      {
        id: 1,
        content: "Отлично",
        likesCount: 3,
        editedAt: null,
        createdAt: new Date(),
        user: { id: 4, username: "vasya", avatarUrl: "/a.png" },
      },
    ]);
    (prisma.bookComment.count as any).mockResolvedValue(42);

    const page = await getBookPageData("voyna-i-mir");

    expect((prisma.bookComment.findMany as any).mock.calls[0][0].take).toBe(10);
    expect(asBookPage(page).comments.items[0].user.username).toBe("vasya");
    expect(asBookPage(page).comments.total).toBe(42);
  });

  it("userLike: true когда лайк есть, false для гостя без запроса к БД", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    // Авторизованный пользователь с лайком
    (prisma.bookLike.findUnique as any).mockResolvedValue({ id: 99 });
    const liked = await getBookPageData("voyna-i-mir", 7);
    expect(asBookPage(liked).userLike).toBe(true);
    expect(
      (prisma.bookLike.findUnique as any).mock.calls[0][0].where.bookId_userId,
    ).toEqual({ bookId: 1, userId: 7 });

    // Гость — запроса к БД нет
    (prisma.bookLike.findUnique as any).mockClear();
    const guest = await getBookPageData("voyna-i-mir");
    expect(asBookPage(guest).userLike).toBe(false);
    expect(prisma.bookLike.findUnique).not.toHaveBeenCalled();
  });

  it("slug из slugHistory → { redirectTo } на актуальный URL (301)", async () => {
    // Книги по старому slug нет, в истории — канон с новым slug
    (prisma.book.findUnique as any)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ slug: "rtut-kelly-hart", status: "published" });
    (prisma.bookSlugHistory.findUnique as any).mockResolvedValue({ bookId: 5 });

    const page = await getBookPageData("rtut-kelli-hart", 1);

    expect(page).toEqual({ redirectTo: "/books/rtut-kelly-hart" });
    expect(characterMocks.getBookCharactersView).not.toHaveBeenCalled();
    expect((prisma.bookSlugHistory.findUnique as any).mock.calls[0][0]).toEqual(
      {
        where: { oldSlug: "rtut-kelli-hart" },
        select: { bookId: true },
      },
    );
  });

  it("slugHistory без опубликованного канона → null (404)", async () => {
    (prisma.book.findUnique as any)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ slug: "rtut-kelly-hart", status: "draft" });
    (prisma.bookSlugHistory.findUnique as any).mockResolvedValue({ bookId: 5 });

    expect(await getBookPageData("rtut-kelli-hart", 1)).toBeNull();
  });

  it("поглощённая книга (mergedIntoId) → { redirectTo } на канон (301)", async () => {
    // Остаток после склейки: книга найдена по slug, но поглощена каноном
    (prisma.book.findUnique as any)
      .mockResolvedValueOnce({ ...publishedBook, mergedIntoId: 5 })
      .mockResolvedValueOnce({ slug: "rtut-kelly-hart", status: "published" });

    const page = await getBookPageData("rtut-kelli-hart", 1);

    expect(page).toEqual({ redirectTo: "/books/rtut-kelly-hart" });
    expect(characterMocks.getBookCharactersView).not.toHaveBeenCalled();
  });

  it("поглощённая книга без опубликованного канона → null (404)", async () => {
    (prisma.book.findUnique as any)
      .mockResolvedValueOnce({ ...publishedBook, mergedIntoId: 5 })
      .mockResolvedValueOnce({ slug: null, status: "draft" });

    expect(await getBookPageData("rtut-kelli-hart", 1)).toBeNull();
    expect(characterMocks.getBookCharactersView).not.toHaveBeenCalled();
  });

  it("bookInsights: попадает в результат при наличии и выбирается из БД", async () => {
    const insights = {
      terms: [
        {
          term: "Термин",
          definition: "Достаточно длинное определение термина.",
        },
      ],
    };
    (prisma.book.findUnique as any).mockResolvedValue({
      ...publishedBook,
      bookInsights: insights,
    });
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    expect(
      (prisma.book.findUnique as any).mock.calls[0][0].select.bookInsights,
    ).toBe(true);
    expect(asBookPage(page).book.bookInsights).toEqual(insights);
  });

  it("bookInsights: null, если у книги смысловых блоков нет", async () => {
    (prisma.book.findUnique as any).mockResolvedValue({
      ...publishedBook,
      bookInsights: null,
    });
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    expect(asBookPage(page).book.bookInsights).toBeNull();
  });

  it("пробрасывает characters из getBookCharactersView(book.id)", async () => {
    const characters = [
      {
        id: 1,
        characterId: 11,
        slug: "pierre-bezukhov",
        name: "Пьер Безухов",
        aliases: [],
        universeSlug: null,
        role: "protagonist",
        summary: "Искатель истины, один из центральных героев романа.",
        traits: ["доброта"],
        relations: [],
        otherBooks: [],
      },
    ];
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    characterMocks.getBookCharactersView.mockResolvedValueOnce(characters);

    const page = await getBookPageData("voyna-i-mir");

    expect(characterMocks.getBookCharactersView).toHaveBeenCalledWith(1);
    expect(asBookPage(page).characters).toEqual(characters);
  });

  it("myTierListMemberships: гость не получает список своих тир-листов", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    // Без пользователя второй raw-запрос (свои тир-листы) не выполняется
    expect((prisma.$queryRaw as any).mock.calls).toHaveLength(1);
    expect(asBookPage(page).myTierListMemberships).toEqual([]);
  });

  it("myTierListMemberships: ряд из размещения, дедуп и «Без ряда»", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any)
      // 0 — публичные тир-листы
      .mockResolvedValueOnce([])
      // 1 — свои тир-листы пользователя
      .mockResolvedValueOnce([
        {
          tierListId: "tl-plans",
          title: "Планы",
          slug: null,
          isPublic: false,
          isInList: true,
          tierId: null,
          tierTitle: null,
          tierColor: null,
        },
        // тот же список, но с рядом: должен победить при дедупе
        {
          tierListId: "tl-plans",
          title: "Планы",
          slug: null,
          isPublic: false,
          isInList: true,
          tierId: 7,
          tierTitle: "S",
          tierColor: "#ff0000",
        },
        {
          tierListId: "tl-fav",
          title: "Любимое",
          slug: "lyubimoe",
          isPublic: true,
          isInList: false,
          tierId: null,
          tierTitle: null,
          tierColor: null,
        },
      ]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir", 5);

    const membershipSql = (prisma.$queryRaw as any).mock.calls[1][0].join(" ");
    expect(membershipSql).toContain('tl."userId"');
    expect(membershipSql).toContain("LEFT JOIN \"BookPlacement\" bp");
    // матчинг по нормализованным title/author, а не по bookId каталога
    expect(membershipSql).toContain("regexp_replace");
    // Отметка «книга в списке» приходит из LEFT JOIN, а не из tierId
    expect(membershipSql).toContain('AS "isInList"');
    expect((prisma.$queryRaw as any).mock.calls[1]).toContain(5);
    expect((prisma.$queryRaw as any).mock.calls[1]).toContain("война и мир");

    expect(asBookPage(page).myTierListMemberships).toEqual([
      {
        tierListId: "tl-plans",
        title: "Планы",
        slug: null,
        isPublic: false,
        isInList: true,
        tierId: 7,
        tierTitle: "S",
        tierColor: "#ff0000",
      },
      {
        tierListId: "tl-fav",
        title: "Любимое",
        slug: "lyubimoe",
        isPublic: true,
        isInList: false,
        tierId: null,
        tierTitle: null,
        tierColor: null,
      },
    ]);
  });
});
