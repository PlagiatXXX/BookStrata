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

/** Кандидат «Других книг автора» — полный набор полей карточки §7. */
const authorBookRow = {
  id: 11,
  slug: "anna-karenina",
  title: "Анна Каренина",
  author: "Лев Толстой",
  coverImageUrl: "/ak.jpg",
  genre: "Классика",
  tags: ["роман"],
  rating: 9,
  publishedYear: 1877,
  seriesId: null,
  seriesOrder: null,
  readingProfile: null,
};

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

  it("similarBooks: matchScore считается по ДНК авторизованного пользователя, профиль не утекает в ответ", async () => {
    const profile = {
      storyFocus: 50,
      emotionalWeight: 50,
      pace: 50,
      darkness: 50,
      scope: 50,
      complexity: 50,
      confidence: {
        storyFocus: 1,
        emotionalWeight: 1,
        pace: 1,
        darkness: 1,
        scope: 1,
        complexity: 1,
      },
      source: "ai",
    };
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any)
      .mockResolvedValueOnce([
        {
          id: 3,
          slug: "mir",
          title: "Мир",
          author: "Автор",
          coverImageUrl: "/c.jpg",
          genre: "Классика",
          tags: [],
          rating: 8,
          publishedYear: 2000,
          readingProfile: profile,
        },
        {
          id: 4,
          slug: "lomanye",
          title: "Без профиля",
          author: "Автор",
          coverImageUrl: "/c2.jpg",
          genre: "Классика",
          tags: [],
          rating: 7,
          publishedYear: 2001,
          readingProfile: null,
        },
      ])
      .mockResolvedValueOnce([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    (prisma.readingDna.findUnique as any).mockResolvedValue({
      storyFocus: 50,
      emotionalWeight: 50,
      pace: 50,
      darkness: 50,
      scope: 50,
      complexity: 50,
    });

    const page = await getBookPageData("voyna-i-mir", 7);

    expect((prisma.readingDna.findUnique as any).mock.calls[0][0].where).toEqual({
      userId: 7,
    });
    const cards = asBookPage(page).similarBooks as Array<Record<string, unknown>>;
    expect(cards[0].matchScore).toBe(100);
    expect(cards[0].readingProfile).toBeUndefined();
    expect(cards[1].matchScore).toBeUndefined();
    expect(cards[1].readingProfile).toBeUndefined();
  });

  it("similarBooks: без ДНК пользователя или без userId matchScore не добавляется", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.book.findMany as any).mockResolvedValue([
      {
        id: 3,
        slug: "mir",
        title: "Мир",
        author: "Автор",
        coverImageUrl: "/c.jpg",
        genre: "Классика",
        tags: [],
        rating: 8,
        publishedYear: 2000,
        readingProfile: {
          storyFocus: 50,
          emotionalWeight: 50,
          pace: 50,
          darkness: 50,
          confidence: { storyFocus: 1, emotionalWeight: 1, pace: 1, darkness: 1 },
          source: "ai",
        },
      },
    ]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const guestPage = await getBookPageData("voyna-i-mir");
    expect(prisma.readingDna.findUnique).not.toHaveBeenCalled();
    expect(
      (asBookPage(guestPage).similarBooks as Array<Record<string, unknown>>)[0]
        .matchScore,
    ).toBeUndefined();

    (prisma.readingDna.findUnique as any).mockResolvedValue(null);
    const noDnaPage = await getBookPageData("voyna-i-mir", 7);
    expect(
      (asBookPage(noDnaPage).similarBooks as Array<Record<string, unknown>>)[0]
        .matchScore,
    ).toBeUndefined();
  });

  it("собирает tierLists/collections/celebrities только публичные", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    // Тир-листы матчатся по названию+автору через $queryRaw (решение 17.08)
    (prisma.$queryRaw as any).mockResolvedValue([
      { id: "t1", slug: "t-1", title: "Лист", isPublic: true, likesCount: 5 },
    ]);
    (prisma.collection.findMany as any).mockResolvedValue([
      { id: 5, slug: "col-5", title: "Подборка", type: "literary" },
    ]);
    (prisma.celebrity.findMany as any).mockResolvedValue([
      { id: 7, slug: "cel-7", name: "Знаменитость" },
    ]);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);
    (prisma.bookLike.findUnique as any).mockResolvedValue(null);

    const page = await getBookPageData("voyna-i-mir", 1);

    expect(page).not.toBeNull();
    expect(asBookPage(page).tierLists).toHaveLength(1);
    expect(asBookPage(page).collections).toHaveLength(1);
    expect(asBookPage(page).celebrities).toHaveLength(1);
    expect(asBookPage(page).book.animatedCoverUrl).toBe("/animated.mp4");
    expect(asBookPage(page).book.pageCount).toBe(512);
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
    // Таблица tier_lists и колонки is_public/likes_count (snake_case через @map в Prisma)
    expect(sqlCall[0].join(" ")).toContain("FROM tier_lists tl");
    expect(sqlCall[0].join(" ")).toContain("tl.is_public = true");
    expect(sqlCall[0].join(" ")).toContain("ORDER BY tl.likes_count DESC");
    expect(sqlCall[0].join(" ")).toContain("regexp_replace");
    // Нормализованные значения title/author передаются параметрами
    expect(sqlCall).toContain("война и мир");
    expect(sqlCall).toContain("лев толстой");
  });

  it("similarBooks: AND статуса + OR по жанру/тегам, лимит 8, без книг автора", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any)
      .mockResolvedValueOnce([{ id: 3, slug: "s", title: "Похожая", author: "Другой", coverImageUrl: null, genre: "Классика", tags: ["роман"], rating: null, publishedYear: null }]) // similarBooks
      .mockResolvedValueOnce([]); // otherBooksByAuthor
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    const similarArgs = (prisma.book.findMany as any).mock.calls[0][0];
    expect(similarArgs.where.status).toBe("published");
    expect(similarArgs.where.id.not).toBe(1);
    // Книги автора исключаются — они уходят в «Другие книги автора» (разделы не пересекаются)
    expect(similarArgs.where.NOT).toEqual([
      { authorId: 10 },
      { author: { equals: "Лев Толстой", mode: "insensitive" } },
    ]);
    expect(similarArgs.where.OR).toHaveLength(2); // genre + tags
    expect(similarArgs.take).toBe(8);
    expect(asBookPage(page).similarBooks).toHaveLength(1);
  });

  it("без жанра и тегов similarBooks не запрашиваются с пустым OR", async () => {
    const bare = { ...publishedBook, genre: null, tags: [] };
    (prisma.book.findUnique as any).mockResolvedValue(bare);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("book");

    // первый findMany — это similarBooks с take 8; OR отсутствует в where,
    // но книги автора всё равно исключаются
    const [similarArgs] = (prisma.book.findMany as any).mock.calls[0];
    expect(similarArgs.where.OR).toBeUndefined();
    expect(similarArgs.where.NOT).toEqual([
      { authorId: 10 },
      { author: { equals: "Лев Толстой", mode: "insensitive" } },
    ]);
    expect(asBookPage(page).similarBooks).toEqual([]);
  });

  it("otherBooksByAuthor: только если authorId, лимит 4, без текущей книги", async () => {
    (prisma.book.findUnique as any).mockResolvedValue(publishedBook);
    (prisma.book.findMany as any)
      .mockResolvedValueOnce([]) // similarBooks
      .mockResolvedValueOnce([authorBookRow]); // otherBooksByAuthor
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    const [, otherArgs] = (prisma.book.findMany as any).mock.calls;
    expect(otherArgs[0].where.OR).toEqual([
      { authorId: 10 },
      { author: { equals: "Лев Толстой", mode: "insensitive" } },
    ]);
    expect(otherArgs[0].where.id.not).toBe(1);
    expect(otherArgs[0].where.status).toBe("published");
    // Кандидатов читаем с запасом: порядок §7 считается в authorBooks.service
    expect(otherArgs[0].take).toBe(60);
    expect(otherArgs[0].orderBy).toEqual([{ id: "asc" }]);
    expect(asBookPage(page).otherBooksByAuthor).toHaveLength(1);
  });

  it("группирует книги автора по имени, если authorId различается или отсутствует", async () => {
    const bookWithoutAuthorId = { ...publishedBook, authorId: null };
    (prisma.book.findUnique as any).mockResolvedValue(bookWithoutAuthorId);
    (prisma.book.findMany as any)
      .mockResolvedValueOnce([]) // similarBooks
      .mockResolvedValueOnce([authorBookRow]); // otherBooksByAuthor
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    await getBookPageData("voyna-i-mir");

    const [similarArgs, otherArgs] = (prisma.book.findMany as any).mock.calls;
    expect(similarArgs[0].where.NOT).toEqual([
      { author: { equals: "Лев Толстой", mode: "insensitive" } },
    ]);
    expect(otherArgs[0].where.OR).toEqual([
      { author: { equals: "Лев Толстой", mode: "insensitive" } },
    ]);
  });

  it("без authorId другие книги автора не запрашиваются", async () => {
    const noAuthor = {
      ...publishedBook,
      author: null,
      authorId: null,
      authorRel: null,
    };
    (prisma.book.findUnique as any).mockResolvedValue(noAuthor);
    (prisma.book.findMany as any).mockResolvedValue([]);
    (prisma.$queryRaw as any).mockResolvedValue([]);
    (prisma.collection.findMany as any).mockResolvedValue([]);
    (prisma.celebrity.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.findMany as any).mockResolvedValue([]);
    (prisma.bookComment.count as any).mockResolvedValue(0);

    const page = await getBookPageData("voyna-i-mir");

    expect((prisma.book.findMany as any).mock.calls).toHaveLength(1); // только similarBooks
    // у similarBooks нет фильтра по автору (автора у книги нет)
    const [similarWhere] = (prisma.book.findMany as any).mock.calls[0];
    expect(similarWhere.NOT).toBeUndefined();
    expect(asBookPage(page).otherBooksByAuthor).toEqual([]);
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
