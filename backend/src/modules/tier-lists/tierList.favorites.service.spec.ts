import { describe, it, expect, vi, beforeEach } from "vitest";

// ─── Фейковая Prisma: фильтрует in-memory данные по where аргументов ───

interface FakeTierList {
  id: string;
  userId: number;
  createdAt: Date;
  updatedAt: Date;
  systemKind: string | null;
  year: number | null;
  slug: string | null;
  title: string;
  isPublic: boolean;
}

interface FakeTier {
  id: number;
  tierListId: string;
  title: string;
  rank: number;
}

interface FakePlacement {
  tierListId: string;
  bookId: number;
  tierId: number | null;
  rank: number;
  createdAt: Date;
  coverImageUrl: string | null; // личная обложка вхождения
  bookCover: string | null; // обложка каталога (book.coverImageUrl)
}

const mocks = vi.hoisted(() => {
  const db: {
    lists: FakeTierList[];
    tiers: FakeTier[];
    placements: FakePlacement[];
    nextTierId: number;
    nextListSeq: number;
  } = { lists: [], tiers: [], placements: [], nextTierId: 1000, nextListSeq: 0 };

   
  const matchList = (l: FakeTierList, where: any): boolean => {
    if (!where) return true;
    if (where.userId !== undefined && l.userId !== where.userId) return false;
    if (where.systemKind !== undefined && l.systemKind !== where.systemKind) return false;
    if (where.year !== undefined && l.year !== where.year) return false;
    if (where.id?.in && !where.id.in.includes(l.id)) return false;
    const ca = where.createdAt;
    if (ca) {
      if (ca.gte && l.createdAt.getTime() < ca.gte.getTime()) return false;
      if (ca.lt && l.createdAt.getTime() >= ca.lt.getTime()) return false;
    }
    return true;
  };

   
  const prisma: any = {
    tierList: {
      findMany: vi.fn(async (args?: { where?: unknown }) =>
        db.lists.filter((l) => matchList(l, args?.where)),
      ),
       
      findFirst: vi.fn(async (args?: any) => {
        const rows = db.lists.filter((l) => matchList(l, args?.where));
        if (args?.orderBy?.updatedAt === "desc") {
          rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
        }
        return rows[0] ?? null;
      }),
       
      create: vi.fn(async (args: any) => {
        const data = args.data;
        // slug @unique в реальной БД: коллизия — P2002, как у Prisma
        if (data.slug && db.lists.some((l) => l.slug === data.slug)) {
          const err = new Error("Unique constraint failed on the fields: (`slug`)") as Error & {
            code?: string;
          };
          err.code = "P2002";
          throw err;
        }
        db.nextListSeq += 1;
        const id = `new-list-${db.nextListSeq}`;
        const list: FakeTierList = {
          id,
          userId: data.userId,
          createdAt: new Date(),
          updatedAt: new Date(),
          systemKind: data.systemKind ?? null,
          year: data.year ?? null,
          slug: data.slug ?? null,
          title: data.title,
          isPublic: data.isPublic ?? false,
        };
        db.lists.push(list);
        const tierInputs: Array<{ title: string; color?: string; rank: number }> =
          data.tiers?.create ?? [];
        const tiers = tierInputs.map((t) => {
          const tier: FakeTier = { id: db.nextTierId++, tierListId: id, title: t.title, rank: t.rank };
          db.tiers.push(tier);
          return tier;
        });
        tiers.sort((a, b) => a.rank - b.rank);
        return { ...list, tiers };
      }),
       
      update: vi.fn(async (args: any) => {
        const list = db.lists.find((l) => l.id === args.where.id);
        if (list) {
          Object.assign(list, args.data ?? {});
          list.updatedAt = new Date();
        }
        return list ?? null;
      }),
    },
    user: {
      findUnique: vi.fn(async (args: any) => {
        if (args?.where?.id === 1) return { username: "fedor" };
        if (args?.where?.id === 2) return { username: "ivan" };
        return null;
      }),
    },
    tier: {

      groupBy: vi.fn(async (args: any) => {
        const ids: string[] = args?.where?.tierListId?.in ?? [];
        const result: Array<{ tierListId: string; _min: { rank: number } }> = [];
        for (const id of ids) {
          const ranks = db.tiers.filter((t) => t.tierListId === id).map((t) => t.rank);
          if (ranks.length > 0) {
            result.push({ tierListId: id, _min: { rank: Math.min(...ranks) } });
          }
        }
        return result;
      }),
       
      findMany: vi.fn(async (args?: any) => {
        let rows = db.tiers;
        const where = args?.where;
        if (where?.OR) {
           
          rows = rows.filter((t: FakeTier) =>
             
            where.OR.some((c: any) => t.tierListId === c.tierListId && t.rank === c.rank),
          );
        }
        if (where?.tierListId?.in) {
          rows = rows.filter((t) => where.tierListId.in.includes(t.tierListId));
        }
        if (where?.rank !== undefined) {
          rows = rows.filter((t) => t.rank === where.rank);
        }
        return [...rows].sort((a, b) => a.rank - b.rank);
      }),
       
      findFirst: vi.fn(async (args?: any) => {
        let rows = db.tiers;
        if (args?.where?.tierListId) {
          rows = rows.filter((t) => t.tierListId === args.where.tierListId);
        }
        rows = [...rows].sort((a, b) => a.rank - b.rank);
        return rows[0] ?? null;
      }),
    },
    bookPlacement: {
       
      findMany: vi.fn(async (args?: any) => {
        let rows = db.placements;
        if (args?.where?.tierId?.in) {
          rows = rows.filter((p) => p.tierId !== null && args.where.tierId.in.includes(p.tierId));
        }
        if (args?.where?.tierListId) {
          rows = rows.filter((p) => p.tierListId === args.where.tierListId);
        }
        return rows.map((p) => ({
          bookId: p.bookId,
          tierId: p.tierId,
          createdAt: p.createdAt,
          coverImageUrl: p.coverImageUrl,
          book: { coverImageUrl: p.bookCover },
        }));
      }),
       
      deleteMany: vi.fn(async (args?: any) => {
        const before = db.placements.length;
        if (args?.where?.tierListId) {
          db.placements = db.placements.filter((p) => p.tierListId !== args.where.tierListId);
        }
        return { count: before - db.placements.length };
      }),
       
      createMany: vi.fn(async (args: any) => {
        const data = args.data as Array<Record<string, unknown>>;
        for (const d of data) {
          db.placements.push({
            tierListId: d.tierListId as string,
            bookId: d.bookId as number,
            tierId: (d.tierId as number | null) ?? null,
            rank: d.rank as number,
            createdAt: new Date(),
            coverImageUrl: null,
            bookCover: null,
          });
        }
        return { count: data.length };
      }),
    },
     
    $transaction: vi.fn(async (cb: any) => cb(prisma)),
  };

  return { db, prisma };
});

vi.mock("../../lib/prisma.js", () => ({ prisma: mocks.prisma }));

import { getFavoritesPreview, collectFavorites } from "./tierList.favorites.service.js";
import { AppError } from "../../lib/errors.js";
import { ErrorCodes } from "../../lib/api-response.js";

// ─── Seed-хелперы ───

const list = (over: Partial<FakeTierList> & { id: string }): FakeTierList => ({
  userId: 1,
  createdAt: new Date(2024, 0, 15),
  updatedAt: new Date(2024, 0, 15),
  systemKind: null,
  year: null,
  slug: null,
  title: "Лист",
  isPublic: false,
  ...over,
});

const tier = (id: number, tierListId: string, title: string, rank: number): FakeTier => ({
  id,
  tierListId,
  title,
  rank,
});

const placement = (over: Partial<FakePlacement> & { tierListId: string; bookId: number; tierId: number }): FakePlacement => ({
  rank: 0,
  createdAt: new Date(2024, 0, 15),
  coverImageUrl: null,
  bookCover: `cover-${over.bookId}.jpg`,
  ...over,
});

/** Три листа юзера 1: книга 10 в верхнем тире каждого, книга 20 — только в одном */
function seedDedup() {
  mocks.db.lists = [
    list({ id: "l1", createdAt: new Date(2024, 1, 1) }),
    list({ id: "l2", createdAt: new Date(2024, 2, 1) }),
    list({ id: "l3", createdAt: new Date(2024, 3, 1) }),
  ];
  mocks.db.tiers = [
    tier(1, "l1", "Шедевр", 0), tier(2, "l1", "Плохо", 4),
    tier(3, "l2", "Шедевр", 0), tier(4, "l2", "Плохо", 4),
    tier(5, "l3", "Шедевр", 0), tier(6, "l3", "Плохо", 4),
  ];
  mocks.db.placements = [
    placement({ tierListId: "l1", bookId: 10, tierId: 1, createdAt: new Date(2024, 1, 2) }),
    placement({ tierListId: "l1", bookId: 20, tierId: 1, createdAt: new Date(2024, 1, 3) }),
    placement({ tierListId: "l2", bookId: 10, tierId: 3, createdAt: new Date(2024, 2, 2) }),
    placement({ tierListId: "l3", bookId: 10, tierId: 5, createdAt: new Date(2024, 3, 2) }),
    // книга 30 — в нижнем тире, в подборку попасть не должна
    placement({ tierListId: "l1", bookId: 30, tierId: 2 }),
  ];
}

beforeEach(() => {
  mocks.db.lists = [];
  mocks.db.tiers = [];
  mocks.db.placements = [];
  mocks.db.nextTierId = 1000;
  mocks.db.nextListSeq = 0;
  vi.clearAllMocks();
});

// ─── getFavoritesPreview ───

describe("getFavoritesPreview", () => {
  it("дедуплицирует книгу из 3 листов: count=3 выше count=1 в covers", async () => {
    seedDedup();

    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(2);
    expect(preview.totalLists).toBe(3);
    expect(preview.covers[0]).toBe("cover-10.jpg");
    expect(preview.covers).toContain("cover-20.jpg");
    expect(preview.covers).not.toContain("cover-30.jpg");
    expect(preview.existingListId).toBeNull();
  });

  it("верхний тир определяется минимальным rank, а не именем «S»", async () => {
    mocks.db.lists = [list({ id: "l1" })];
    mocks.db.tiers = [
      tier(1, "l1", "Лучшее", 2),
      tier(2, "l1", "S", 5), // называется S, но rank ниже верхнего
      tier(3, "l1", "Середина", 3),
    ];
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 11, tierId: 1 }),
      placement({ tierListId: "l1", bookId: 12, tierId: 2 }),
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(1);
    expect(preview.covers).toEqual(["cover-11.jpg"]);
  });

  it("берёт все тиры с одинаковым минимальным rank", async () => {
    mocks.db.lists = [list({ id: "l1" })];
    mocks.db.tiers = [
      tier(1, "l1", "A", 0),
      tier(2, "l1", "B", 0),
      tier(3, "l1", "C", 1),
    ];
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 11, tierId: 1 }),
      placement({ tierListId: "l1", bookId: 12, tierId: 2 }),
      placement({ tierListId: "l1", bookId: 13, tierId: 3 }),
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(2);
    expect(preview.covers).toContain("cover-11.jpg");
    expect(preview.covers).toContain("cover-12.jpg");
  });

  it("фильтр по году ограничивает скоуп листов", async () => {
    mocks.db.lists = [
      list({ id: "l2024", createdAt: new Date(2024, 5, 1) }),
      list({ id: "l2025", createdAt: new Date(2025, 5, 1) }),
    ];
    mocks.db.tiers = [tier(1, "l2024", "Шедевр", 0), tier(2, "l2025", "Шедевр", 0)];
    mocks.db.placements = [
      placement({ tierListId: "l2024", bookId: 11, tierId: 1 }),
      placement({ tierListId: "l2025", bookId: 12, tierId: 2 }),
    ];

    const preview = await getFavoritesPreview(1, 2024);

    expect(preview.totalLists).toBe(1);
    expect(preview.totalBooks).toBe(1);
    expect(preview.covers).toEqual(["cover-11.jpg"]);
  });

  it("границы года: 1 января 00:00 и 31 декабря 23:59 выбранного года — в скоупе, 1 января следующего — нет", async () => {
    mocks.db.lists = [
      list({ id: "jan1", createdAt: new Date(Date.UTC(2024, 0, 1, 0, 0, 0)) }),
      list({ id: "dec31", createdAt: new Date(Date.UTC(2024, 11, 31, 23, 59)) }),
      list({ id: "nextJan1", createdAt: new Date(Date.UTC(2025, 0, 1, 0, 0, 0)) }),
    ];
    mocks.db.tiers = [
      tier(1, "jan1", "Шедевр", 0),
      tier(2, "dec31", "Шедевр", 0),
      tier(3, "nextJan1", "Шедевр", 0),
    ];
    mocks.db.placements = [
      placement({ tierListId: "jan1", bookId: 11, tierId: 1 }),
      placement({ tierListId: "dec31", bookId: 12, tierId: 2 }),
      placement({ tierListId: "nextJan1", bookId: 13, tierId: 3 }),
    ];

    const preview = await getFavoritesPreview(1, 2024);

    expect(preview.totalLists).toBe(2);
    expect(preview.totalBooks).toBe(2);
    expect(preview.covers).toContain("cover-11.jpg");
    expect(preview.covers).toContain("cover-12.jpg");
    expect(preview.covers).not.toContain("cover-13.jpg");
  });

  it("tie-breaker: равные count и lastPlacedAt сортируются по bookId ASC", async () => {
    mocks.db.lists = [list({ id: "l1" })];
    mocks.db.tiers = [tier(1, "l1", "Шедевр", 0)];
    const sameAt = new Date(2024, 0, 15);
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 30, tierId: 1, createdAt: sameAt }),
      placement({ tierListId: "l1", bookId: 10, tierId: 1, createdAt: sameAt }),
      placement({ tierListId: "l1", bookId: 20, tierId: 1, createdAt: sameAt }),
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.covers).toEqual(["cover-10.jpg", "cover-20.jpg", "cover-30.jpg"]);
  });

  it("years — distinct годы всех листов пользователя DESC, без фильтра по году", async () => {
    mocks.db.lists = [
      list({ id: "a", createdAt: new Date(2023, 3, 1) }),
      list({ id: "b", createdAt: new Date(2025, 3, 1) }),
      list({ id: "c", createdAt: new Date(2025, 8, 1) }),
      list({ id: "d", userId: 2, createdAt: new Date(2026, 0, 1) }),
    ];

    const preview = await getFavoritesPreview(1, 2023);

    expect(preview.years).toEqual([2025, 2023]);
  });

  it("existingListId находится по systemKind+year", async () => {
    mocks.db.lists = [
      list({ id: "fav-2024", systemKind: "favorites", year: 2024, updatedAt: new Date(2024, 6, 1) }),
      list({ id: "fav-all", systemKind: "favorites", year: null, updatedAt: new Date(2024, 6, 2) }),
      list({ id: "fav-2025", systemKind: "favorites", year: 2025, updatedAt: new Date(2025, 6, 1) }),
      list({ id: "regular-2024", year: 2024 }),
    ];

    expect((await getFavoritesPreview(1, 2024)).existingListId).toBe("fav-2024");
    expect((await getFavoritesPreview(1)).existingListId).toBe("fav-all");
    expect((await getFavoritesPreview(1, 2030)).existingListId).toBeNull();
  });

  it("при дубликатах existing берёт самый свежий по updatedAt", async () => {
    mocks.db.lists = [
      list({ id: "fav-old", systemKind: "favorites", year: 2024, updatedAt: new Date(2024, 6, 1) }),
      list({ id: "fav-new", systemKind: "favorites", year: 2024, updatedAt: new Date(2025, 0, 1) }),
    ];

    expect((await getFavoritesPreview(1, 2024)).existingListId).toBe("fav-new");
  });

  it("пустой результат: totalBooks=0, covers=[]", async () => {
    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(0);
    expect(preview.totalLists).toBe(0);
    expect(preview.covers).toEqual([]);
    expect(preview.years).toEqual([]);
    expect(preview.existingListId).toBeNull();
  });

  it("системный favorites лист не является источником агрегации", async () => {
    mocks.db.lists = [
      list({ id: "fav", systemKind: "favorites", year: null }),
      list({ id: "l1" }),
    ];
    mocks.db.tiers = [tier(1, "fav", "Шедевр", 0), tier(2, "l1", "Шедевр", 0)];
    mocks.db.placements = [
      placement({ tierListId: "fav", bookId: 11, tierId: 1 }),
      placement({ tierListId: "l1", bookId: 12, tierId: 2 }),
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(1);
    expect(preview.totalLists).toBe(1);
    expect(preview.covers).toEqual(["cover-12.jpg"]);
  });

  it("totalLists считает только листы-источники: лист без книг в топ-тире не учитывается", async () => {
    mocks.db.lists = [
      list({ id: "l1" }),
      list({ id: "l2-only-lower" }),
      list({ id: "l3-empty-top" }),
    ];
    mocks.db.tiers = [
      tier(1, "l1", "Шедевр", 0), tier(2, "l1", "Плохо", 4),
      tier(3, "l2-only-lower", "Шедевр", 0), tier(4, "l2-only-lower", "Плохо", 4),
      tier(5, "l3-empty-top", "Шедевр", 0), tier(6, "l3-empty-top", "Плохо", 4),
    ];
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 10, tierId: 1 }), // единственный источник
      // l2: книги только в нижнем тире — источником не является
      placement({ tierListId: "l2-only-lower", bookId: 20, tierId: 4 }),
      // l3: топ-тир пустой, книг нет нигде — источником не является
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalLists).toBe(1);
    expect(preview.totalBooks).toBe(1);
    expect(preview.covers).toEqual(["cover-10.jpg"]);
  });

  it("totalLists: два топ-тира одного листа с книгами считаются как один лист", async () => {
    mocks.db.lists = [list({ id: "l1" }), list({ id: "l2" })];
    mocks.db.tiers = [
      tier(1, "l1", "A", 0), tier(2, "l1", "B", 0), tier(3, "l1", "C", 1),
      tier(4, "l2", "Шедевр", 0),
    ];
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 11, tierId: 1 }),
      placement({ tierListId: "l1", bookId: 12, tierId: 2 }),
      // l2 без книг в топ-тире — в totalLists не входит
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalLists).toBe(1);
    expect(preview.totalBooks).toBe(2);
  });

  it("totalLists=0, когда ни один лист скоупа не дал книг в топ-тир", async () => {
    mocks.db.lists = [list({ id: "l1" }), list({ id: "l2" })];
    mocks.db.tiers = [
      tier(1, "l1", "Шедевр", 0), tier(2, "l1", "Плохо", 4),
      tier(3, "l2", "Шедевр", 0), tier(4, "l2", "Плохо", 4),
    ];
    mocks.db.placements = [
      placement({ tierListId: "l1", bookId: 10, tierId: 2 }), // только нижний тир
      // l2 — вообще без placements
    ];

    const preview = await getFavoritesPreview(1);

    expect(preview.totalLists).toBe(0);
    expect(preview.totalBooks).toBe(0);
    expect(preview.covers).toEqual([]);
  });

  it("covers — первые 8 в порядке сортировки, null пропускаются", async () => {
    mocks.db.lists = [list({ id: "l1" })];
    mocks.db.tiers = [tier(1, "l1", "Шедевр", 0)];
    // 10 книг count=1; сортировка по max(createdAt) DESC; самая свежая — без обложки
    for (let i = 0; i < 10; i++) {
      mocks.db.placements.push(
        placement({
          tierListId: "l1",
          bookId: 100 + i,
          tierId: 1,
          createdAt: new Date(2024, 0, i + 1),
          bookCover: i === 9 ? null : `cover-${100 + i}.jpg`,
        }),
      );
    }

    const preview = await getFavoritesPreview(1);

    expect(preview.totalBooks).toBe(10);
    expect(preview.covers).toHaveLength(8);
    expect(preview.covers[0]).toBe("cover-108.jpg");
    expect(preview.covers).not.toContain(null);
  });
});

// ─── collectFavorites ───

describe("collectFavorites", () => {
  it("при 0 книгах бросает ошибку с кодом FAVORITES_EMPTY (409)", async () => {
    await expect(collectFavorites(1)).rejects.toMatchObject({
      code: ErrorCodes.FAVORITES_EMPTY,
      statusCode: 409,
    });
    await expect(collectFavorites(1)).rejects.toBeInstanceOf(AppError);
  });

  it("создаёт новый публичный лист: title по году, systemKind, isPublic=true, slug с годом и username, placements в первый тир по порядку", async () => {
    seedDedup();

    const result = await collectFavorites(1, 2024);

    expect(result.created).toBe(true);
    expect(result.booksCount).toBe(2);
    expect(result.id).toBeTruthy();
    expect(result.slug).toBe("moi-lyubimye-knigi-2024-fedor");
    // username запрашивается один раз и только в create-ветке
    expect(mocks.prisma.user.findUnique).toHaveBeenCalledTimes(1);
    expect(mocks.prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 1 },
      select: { username: true },
    });

    const createArgs = mocks.prisma.tierList.create.mock.calls[0][0];
    expect(createArgs.data.userId).toBe(1);
    expect(createArgs.data.title).toBe("Любимое за 2024");
    expect(createArgs.data.slug).toBe("moi-lyubimye-knigi-2024-fedor");
    expect(createArgs.data.year).toBe(2024);
    expect(createArgs.data.systemKind).toBe("favorites");
    expect(createArgs.data.isPublic).toBe(true);
    expect(mocks.db.lists.find((l) => l.id === result.id)?.isPublic).toBe(true);
    expect(createArgs.data.tiers.create).toEqual([
      { title: "Шедевр", color: "#FF6B6B", rank: 0 },
      { title: "Отлично", color: "#4ECDC4", rank: 1 },
      { title: "Хорошо", color: "#45B7D1", rank: 2 },
      { title: "Средне", color: "#96CEB4", rank: 3 },
      { title: "Плохо", color: "#FFEAA7", rank: 4 },
    ]);

    const createManyArgs = mocks.prisma.bookPlacement.createMany.mock.calls[0][0];
    expect(createManyArgs.data).toHaveLength(2);
    // порядок сортировки: книга 10 (count=3) раньше книги 20 (count=1)
    expect(createManyArgs.data[0]).toMatchObject({ bookId: 10, rank: 0 });
    expect(createManyArgs.data[1]).toMatchObject({ bookId: 20, rank: 1 });
    // все placements — в первый тир созданного листа
    const firstTierId = createManyArgs.data[0].tierId;
    expect(createManyArgs.data.every((d: { tierId: number }) => d.tierId === firstTierId)).toBe(true);
    const firstTier = mocks.db.tiers.find((t) => t.id === firstTierId);
    expect(firstTier?.rank).toBe(0);
  });

  it("без года: title «Мои любимые книги из всех тир-листов», year=null, slug без года, лист публичен", async () => {
    seedDedup();

    const result = await collectFavorites(1);

    expect(result.slug).toBe("moi-lyubimye-knigi-fedor");
    const createArgs = mocks.prisma.tierList.create.mock.calls[0][0];
    expect(createArgs.data.title).toBe("Мои любимые книги из всех тир-листов");
    expect(createArgs.data.slug).toBe("moi-lyubimye-knigi-fedor");
    expect(createArgs.data.year).toBeNull();
    expect(createArgs.data.isPublic).toBe(true);
  });

  it("коллизия slug: P2002 по @unique не падает — fallback со случайным суффиксом", async () => {
    seedDedup();
    // slug по username уже занят чужим листом
    mocks.db.lists.push(
      list({ id: "occupant", userId: 2, slug: "moi-lyubimye-knigi-2024-fedor" }),
    );

    const result = await collectFavorites(1, 2024);

    expect(result.created).toBe(true);
    expect(result.slug).toMatch(/^moi-lyubimye-knigi-2024-fedor-[a-z0-9]+$/);
    expect(result.slug).not.toBe("moi-lyubimye-knigi-2024-fedor");
    // первая попытка (чистый slug) упала по P2002, вторая — со случайным суффиксом
    expect(mocks.prisma.tierList.create).toHaveBeenCalledTimes(2);
    expect(mocks.prisma.tierList.create.mock.calls[0][0].data.slug).toBe(
      "moi-lyubimye-knigi-2024-fedor",
    );
    expect(mocks.prisma.tierList.create.mock.calls[1][0].data.slug).toBe(result.slug);
    expect(mocks.prisma.tierList.create.mock.calls[1][0].data.isPublic).toBe(true);
    // placements не задвоились от упавшей первой попытки
    expect(mocks.db.placements.filter((p) => p.tierListId === result.id)).toHaveLength(2);
  });

  it("обновляет существующий лист: created=false, placements пересозданы в его первый тир, slug и закрытость не меняются", async () => {
    seedDedup();
    mocks.db.lists.push(
      list({ id: "fav-2024", systemKind: "favorites", year: 2024, slug: "fav-slug", isPublic: false, updatedAt: new Date(2024, 5, 1) }),
    );
    mocks.db.tiers.push(tier(50, "fav-2024", "Шедевр", 0), tier(51, "fav-2024", "Отлично", 1));
    mocks.db.placements.push(placement({ tierListId: "fav-2024", bookId: 999, tierId: 50 }));

    const result = await collectFavorites(1, 2024);

    expect(result).toEqual({ id: "fav-2024", slug: "fav-slug", created: false, booksCount: 2 });
    expect(mocks.prisma.tierList.create).not.toHaveBeenCalled();
    // username нужен только в create-ветке — при обновлении не запрашиваем
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();

    const deleteArgs = mocks.prisma.bookPlacement.deleteMany.mock.calls[0][0];
    expect(deleteArgs.where.tierListId).toBe("fav-2024");
    // старая placement книги 999 удалена из фейковой БД
    expect(mocks.db.placements.some((p) => p.bookId === 999)).toBe(false);
    expect(mocks.db.placements.filter((p) => p.tierListId === "fav-2024")).toHaveLength(2);

    const createManyArgs = mocks.prisma.bookPlacement.createMany.mock.calls[0][0];
    expect(createManyArgs.data).toHaveLength(2);
    expect(createManyArgs.data[0]).toMatchObject({ bookId: 10, tierId: 50, rank: 0 });
    expect(createManyArgs.data[1]).toMatchObject({ bookId: 20, tierId: 50, rank: 1 });

    // пересборка обновляет updatedAt существующего листа
    expect(mocks.prisma.tierList.update).toHaveBeenCalledWith({
      where: { id: "fav-2024" },
      data: {},
    });
    const fav = mocks.db.lists.find((l) => l.id === "fav-2024");
    expect(fav?.updatedAt.getTime()).toBeGreaterThan(new Date(2024, 5, 1).getTime());
    // ручной выбор пользователя уважается: закрытый лист остаётся закрытым, slug — прежним
    expect(fav?.isPublic).toBe(false);
    expect(fav?.slug).toBe("fav-slug");
  });

  it("existing без тиров: AppError 500, deleteMany вызван", async () => {
    seedDedup();
    // Системный лист существует, но тиров у него нет (битая инварианта)
    mocks.db.lists.push(
      list({ id: "fav-broken", systemKind: "favorites", year: 2024, slug: "broken" }),
    );

    // Комментарий: откат транзакции в проде гарантирует только Prisma ($transaction);
    // фейк транзакцию не эмулирует, поэтому проверяем ошибку и вызов deleteMany,
    // а не состояние БД после throw.
    let error: unknown;
    try {
      await collectFavorites(1, 2024);
    } catch (e) {
      error = e;
    }

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 500, code: "internal_error" });
    expect(mocks.prisma.bookPlacement.deleteMany).toHaveBeenCalled();
    const deleteArgs = mocks.prisma.bookPlacement.deleteMany.mock.calls[0][0];
    expect(deleteArgs.where.tierListId).toBe("fav-broken");
    expect(mocks.prisma.bookPlacement.createMany).not.toHaveBeenCalled();
  });

  it("повторный collect тем же скоупом: created=true затем false, booksCount тот же, placements не задвоились", async () => {
    seedDedup();

    const first = await collectFavorites(1, 2024);
    expect(first.created).toBe(true);
    expect(first.booksCount).toBe(2);
    expect(mocks.db.placements.filter((p) => p.tierListId === first.id)).toHaveLength(2);

    const second = await collectFavorites(1, 2024);
    expect(second.created).toBe(false);
    expect(second.id).toBe(first.id);
    expect(second.booksCount).toBe(first.booksCount);
    // повторный collect не меняет slug и публичность созданного листа
    expect(second.slug).toBe(first.slug);
    expect(first.slug).toBe("moi-lyubimye-knigi-2024-fedor");
    expect(mocks.db.lists.find((l) => l.id === first.id)?.isPublic).toBe(true);
    expect(mocks.db.lists.find((l) => l.id === first.id)?.slug).toBe(first.slug);

    const placementsOfList = mocks.db.placements.filter((p) => p.tierListId === first.id);
    expect(placementsOfList).toHaveLength(2);
    expect(placementsOfList.map((p) => p.bookId).sort((a, b) => a - b)).toEqual([10, 20]);
    // всего placements: 5 исходных + 2 подборки (без задвоения при пересборке)
    expect(mocks.db.placements).toHaveLength(7);
  });
});
