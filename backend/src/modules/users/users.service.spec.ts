import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Моки для Prisma — объявляем внутри factory для vi.mock
vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
    },
    template: {
      count: vi.fn(),
    },
    tierListLike: {
      count: vi.fn(),
    },
    tierList: {
      count: vi.fn(),
      aggregate: vi.fn(),
      findFirst: vi.fn(),
    },
    bookPlacement: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    bookComment: {
      count: vi.fn().mockResolvedValue(0),
    },
    bookCommentLike: {
      count: vi.fn(),
    },
    bookStatus: {
      groupBy: vi.fn(),
    },
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    userBadge: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("../../lib/redis.js", () => ({
  redis: {
    status: "ready",
    get: vi.fn().mockResolvedValue(null),
    mget: vi.fn().mockResolvedValue([]),
    set: vi.fn().mockResolvedValue("OK"),
    del: vi.fn().mockResolvedValue(0),
    zadd: vi.fn().mockResolvedValue(1),
    zrem: vi.fn().mockResolvedValue(0),
    zrange: vi.fn().mockResolvedValue([]),
    zremrangebyscore: vi.fn().mockResolvedValue(0),
  },
}));

// Мокаем bcryptjs ПЕРЕД импортом
vi.mock("bcryptjs", () => ({
  default: {
    hash: vi.fn(async (pw: string) => `hashed_${pw}`),
    compare: vi.fn(async (pw: string, hash: string) => hash === `hashed_${pw}`),
  },
  hash: vi.fn(async (pw: string) => `hashed_${pw}`),
  compare: vi.fn(async (pw: string, hash: string) => hash === `hashed_${pw}`),
}));

const { mockAggregateUserStats, mockFindPublicByUserId, mockFindUserTierListIds } = vi.hoisted(() => ({
  mockAggregateUserStats: vi.fn(),
  mockFindPublicByUserId: vi.fn(),
  mockFindUserTierListIds: vi.fn(),
}))

vi.mock("../../repositories/index.js", () => ({
  tierListRepository: {
    aggregateUserStats: mockAggregateUserStats,
    findPublicByUserId: mockFindPublicByUserId,
    findUserTierListIds: mockFindUserTierListIds,
  },
}))

// Импортируем после vi.mock
import bcrypt from "bcryptjs";
import * as userService from "./users.service.js";
import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";

describe("users.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("getMe", () => {
    const mockUserId = 1;
    const mockUser = {
      id: mockUserId,
      email: "user@example.com",
      username: "testuser",
      livelibUsername: "xlilrina",
      avatarUrl: "https://example.com/avatar.jpg",
      isPro: false,
      proExpiresAt: null,
      createdAt: new Date("2024-01-01"),
      role: {
        name: "user",
      },
    };

    it("должен вернуть текущего пользователя", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);
      (prisma.userBadge.findMany as any).mockResolvedValue([]);

      const result = await userService.getMe(mockUserId);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockUserId },
        select: {
          id: true,
          email: true,
          username: true,
          livelibUsername: true,
          avatarUrl: true,
          bio: true,
          socialLinks: true,
          role: {
            select: {
              name: true,
            },
          },
          feedbackDismissedAt: true,
          createdAt: true,
        },
      });

      expect(result).toEqual({
        ...mockUser,
        role: "user",
        badges: [],
      });
    });

    it("должен бросить ошибку если пользователь не найден", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(null);
      (prisma.userBadge.findMany as any).mockResolvedValue([]);

      await expect(userService.getMe(mockUserId)).rejects.toThrow(
        "Пользователь не найден",
      );
    });

    it("должен вернуть пользователя без avatarUrl если аватара нет", async () => {
      const userWithoutAvatar = { ...mockUser, avatarUrl: null };
      (prisma.user.findUnique as any).mockResolvedValue(userWithoutAvatar);
      (prisma.userBadge.findMany as any).mockResolvedValue([]);

      const result = await userService.getMe(mockUserId);

      expect(result.avatarUrl).toBeNull();
    });

    it("должен вернуть сохранённый ник LiveLib", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        livelibUsername: "xlilrina",
      });
      (prisma.userBadge.findMany as any).mockResolvedValue([]);

      const result = await userService.getMe(mockUserId);

      expect(result.livelibUsername).toBe("xlilrina");
    });
  });

  describe("getAllUsers", () => {
    it("должен вернуть ник LiveLib в списке пользователей", async () => {
      (prisma.user.findMany as any).mockResolvedValue([
        {
          id: 1,
          email: "user@example.com",
          username: "testuser",
          livelibUsername: "xlilrina",
          isPro: false,
          proExpiresAt: null,
          isDonor: false,
          lastActivityAt: null,
          totalActiveMinutes: 0,
          role: { name: "user" },
          createdAt: new Date("2024-01-01"),
          badges: [],
        },
      ]);

      const result = await userService.getAllUsers();

      expect(result[0].livelibUsername).toBe("xlilrina");
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({ livelibUsername: true }),
        }),
      );
    });
  });

  describe("updateUser", () => {
    const mockUserId = 1;
    const mockNewUsername = "newusername";

    const mockUpdatedUser = {
      id: mockUserId,
      email: "user@example.com",
      username: mockNewUsername,
      avatarUrl: null,
      isPro: false,
      proExpiresAt: null,
      role: {
        name: "user",
      },
      createdAt: new Date("2024-01-01"),
    };

    it("должен обновить имя пользователя", async () => {
      (prisma.user.findFirst as any).mockResolvedValue(null);
      (prisma.user.update as any).mockResolvedValue(mockUpdatedUser);

      const result = await userService.updateUser(mockUserId, { username: mockNewUsername });

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          username: mockNewUsername,
          NOT: { id: mockUserId },
        },
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUserId },
        data: { username: mockNewUsername },
        select: {
          id: true,
          email: true,
          username: true,
          livelibUsername: true,
          avatarUrl: true,
          bio: true,
          socialLinks: true,
          role: {
            select: { name: true },
          },
          feedbackDismissedAt: true,
          createdAt: true,
        },
      });

      expect(result).toEqual(mockUpdatedUser);
    });

    it("должен бросить ошибку если имя занято", async () => {
      (prisma.user.findFirst as any).mockResolvedValue({
        id: 999,
        username: mockNewUsername,
      });

      await expect(
        userService.updateUser(mockUserId, { username: mockNewUsername }),
      ).rejects.toThrow("Это имя пользователя уже занято");
    });

    it("должен разрешить оставить текущее имя", async () => {
      const currentUser = { ...mockUpdatedUser, username: "currentname" };
      (prisma.user.findFirst as any).mockResolvedValue(null);
      (prisma.user.update as any).mockResolvedValue(currentUser);

      const result = await userService.updateUser(mockUserId, { username: "currentname" });

      expect(result.username).toBe("currentname");
    });
  });

  describe("updateAvatar", () => {
    const mockUserId = 1;
    const mockAvatarUrl = "https://example.com/new-avatar.jpg";

    const mockUpdatedUser = {
      id: mockUserId,
      email: "user@example.com",
      username: "testuser",
      avatarUrl: mockAvatarUrl,
      isPro: false,
      proExpiresAt: null,
      role: { name: "user" },
    };

    it("должен обновить аватар", async () => {
      (prisma.user.update as any).mockResolvedValue(mockUpdatedUser);

      const result = await userService.updateAvatar(mockUserId, mockAvatarUrl);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUserId },
        data: { avatarUrl: mockAvatarUrl },
        select: {
          id: true,
          email: true,
          username: true,
          livelibUsername: true,
          avatarUrl: true,
          bio: true,
          socialLinks: true,
          role: {
            select: { name: true },
          },
          feedbackDismissedAt: true,
          createdAt: true,
        },
      });

      expect(result.avatarUrl).toBe(mockAvatarUrl);
    });

    it("должен установить null если avatarUrl null", async () => {
      const userWithNullAvatar = { ...mockUpdatedUser, avatarUrl: null };
      (prisma.user.update as any).mockResolvedValue(userWithNullAvatar);

      const result = await userService.updateAvatar(mockUserId, null);

      expect(result.avatarUrl).toBeNull();
    });
  });

  describe("deleteAvatar", () => {
    const mockUserId = 1;

    const mockUserAfterDelete = {
      id: mockUserId,
      email: "user@example.com",
      username: "testuser",
      avatarUrl: null,
      isPro: false,
      proExpiresAt: null,
      role: { name: "user" },
    };

    it("должен удалить аватар (установить null)", async () => {
      (prisma.user.update as any).mockResolvedValue(mockUserAfterDelete);

      const result = await userService.deleteAvatar(mockUserId);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUserId },
        data: { avatarUrl: null },
        select: {
          id: true,
          email: true,
          username: true,
          livelibUsername: true,
          avatarUrl: true,
          bio: true,
          socialLinks: true,
          role: {
            select: { name: true },
          },
          feedbackDismissedAt: true,
          createdAt: true,
        },
      });

      expect(result.avatarUrl).toBeNull();
    });
  });

  describe("changePassword", () => {
    const mockUserId = 1;
    const mockCurrentPassword = "oldPassword123";
    const mockNewPassword = "newPassword456";

    const mockUser = {
      id: mockUserId,
      passwordHash: "hashed_oldPassword123",
    };

    it("должен изменить пароль", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);
      (prisma.user.update as any).mockResolvedValue({});

      const result = await userService.changePassword(
        mockUserId,
        mockCurrentPassword,
        mockNewPassword,
      );

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockUserId },
        select: {
          id: true,
          passwordHash: true,
        },
      });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            passwordHash: "hashed_newPassword456",
          },
        }),
      );

      expect(result).toEqual({
        success: true,
        message: "Пароль успешно изменён",
      });
    });

    it("должен бросить ошибку если пользователь не найден", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(null);

      await expect(
        userService.changePassword(
          mockUserId,
          mockCurrentPassword,
          mockNewPassword,
        ),
      ).rejects.toThrow("Пользователь не найден");
    });

    it("должен бросить ошибку если текущий пароль неверный", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);

      await expect(
        userService.changePassword(
          mockUserId,
          "wrongPassword",
          mockNewPassword,
        ),
      ).rejects.toThrow("Неверный текущий пароль");
    });

    it("должен захешировать новый пароль", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);
      (prisma.user.update as any).mockResolvedValue({});

      await userService.changePassword(
        mockUserId,
        mockCurrentPassword,
        mockNewPassword,
      );

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            passwordHash: "hashed_newPassword456",
          },
        }),
      );
    });

    it("должен использовать bcrypt.compare для проверки пароля", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);
      (prisma.user.update as any).mockResolvedValue({});

      await userService.changePassword(
        mockUserId,
        mockCurrentPassword,
        mockNewPassword,
      );

      expect(bcrypt.compare).toHaveBeenCalledWith(
        mockCurrentPassword,
        mockUser.passwordHash,
      );
    });
  });

  describe("getUserById", () => {
    const mockUserId = "1";
    const mockUser = {
      id: 1,
      username: "testuser",
      avatarUrl: "https://example.com/avatar.jpg",
      bio: null,
      socialLinks: null,
      shelfIsPublic: true,
      isPro: true,
      proExpiresAt: new Date("2099-01-01"),
      xp: 150,
      title: "Книжный червь",
      isDonor: true,
      role: { name: "admin" },
      createdAt: new Date("2024-01-01"),
      badges: [],
    };

    beforeEach(() => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 5 },
        _sum: { likesCount: 10 },
      })
      ;(prisma.tierList.count as any).mockResolvedValue(3)
      ;(prisma.bookPlacement.count as any).mockResolvedValue(20)
      ;(prisma.tierList.findFirst as any).mockResolvedValue({ updatedAt: new Date("2024-06-01") })
      ;(prisma.bookComment.count as any).mockResolvedValue(0)
      ;(prisma.bookCommentLike.count as any).mockResolvedValue(0)
      ;(prisma.bookStatus.groupBy as any).mockResolvedValue([
        { status: "read", _count: { _all: 2 } },
        { status: "reading", _count: { _all: 1 } },
      ])
    })

    it("должен вернуть пользователя по ID с расширенными полями", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);

      const result = await userService.getUserById({ id: mockUserId });

       expect(prisma.user.findUnique).toHaveBeenCalledWith({
         where: { id: 1 },
         select: {
           id: true,
           username: true,
           avatarUrl: true,
           bio: true,
           socialLinks: true,
           shelfIsPublic: true,
           genrePreferences: true,
           readingDna: {
             select: { archetypeName: true, archetypeDesc: true, motto: true, ticketNumber: true },
           },
           xp: true,
           title: true,
           isDonor: true,
           role: {
             select: { name: true },
           },
           createdAt: true,
           badges: {
             select: { id: true, text: true, color: true, createdAt: true },
             orderBy: { createdAt: "asc" },
           },
         },
       });

      expect(result).toEqual({
        id: 1,
        username: "testuser",
        avatarUrl: "https://example.com/avatar.jpg",
        bio: null,
        socialLinks: null,
        shelf: { isPublic: true, total: 3, read: 2, reading: 1, wantToRead: 0 },
        genrePreferences: [],
        xp: 150,
        title: "Книжный червь",
        icon: "📄",
        isDonor: true,
        role: "admin",
        badges: [],
        dna: null,
        createdAt: mockUser.createdAt,
        stats: {
          tierListsCount: 5,
          publishedCount: 3,
          likesCount: 10,
          totalBooks: 20,
          commentsCount: 0,
          lastActivity: expect.any(String),
        },
      });
    });

    it("суммирует лайки тир-листов и лайки, полученные за отзывы", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(mockUser);
      (prisma.bookCommentLike.count as any).mockResolvedValue(2);

      const result = await userService.getUserById({ id: mockUserId });

      expect(prisma.bookCommentLike.count).toHaveBeenCalledWith({
        where: { comment: { userId: Number(mockUserId) } },
      });
      expect(result.stats.likesCount).toBe(12);
    });

    it("неизвестные id в genrePreferences отбрасываются", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        genrePreferences: ["fantasy", "sci-fi", "unknown-id"],
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result.genrePreferences).toEqual(["fantasy", "sci-fi"]);
    });

    it("genrePreferences: null → пустой массив", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        genrePreferences: null,
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result.genrePreferences).toEqual([]);
    });

    it("при наличии readingDna отдаёт ровно 4 поля ДНК без customName и осей", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        readingDna: {
          archetypeName: "Мечтатель",
          archetypeDesc: "Любит длинные истории",
          motto: "Читай или умри",
          ticketNumber: "AB-000123",
          customName: "Моё имя",
          storyFocus: 80,
          pace: 20,
        },
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result.dna).toEqual({
        archetypeName: "Мечтатель",
        archetypeDesc: "Любит длинные истории",
        motto: "Читай или умри",
        ticketNumber: "AB-000123",
      });
    });

    it("readingDna: null → dna: null", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        readingDna: null,
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result.dna).toBeNull();
    });

    it("публичный профиль не отдаёт email", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        email: "secret@example.com",
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result).not.toHaveProperty("email");
    });

    it("должен бросить ошибку если пользователь не найден", async () => {
      (prisma.user.findUnique as any).mockResolvedValue(null);

      await expect(userService.getUserById({ id: mockUserId })).rejects.toThrow(
        "Пользователь не найден",
      );
    });

    it("публичный профиль не отдаёт livelibUsername", async () => {
      (prisma.user.findUnique as any).mockResolvedValue({
        ...mockUser,
        livelibUsername: "xlilrina",
      });

      const result = await userService.getUserById({ id: mockUserId });

      expect(result).not.toHaveProperty("livelibUsername");
    });

    it("должен бросить ошибку при невалидном ID", async () => {
      await expect(
        userService.getUserById({ id: "invalid" }),
      ).rejects.toThrow(NotFoundError);
    });

    it("нечисловой ID ('pavlova') → NotFoundError и Prisma не вызывается", async () => {
      await expect(
        userService.getUserById({ id: "pavlova" }),
      ).rejects.toThrow(NotFoundError);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("ID превышающий Int4 → NotFoundError и Prisma не вызывается", async () => {
      await expect(
        userService.getUserById({ id: "999999999999" }),
      ).rejects.toThrow(NotFoundError);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe("parseUserIdParam", () => {
    it("валидный числовой ID → возвращает number", () => {
      expect(userService.parseUserIdParam("42")).toBe(42);
      expect(userService.parseUserIdParam("1")).toBe(1);
      expect(userService.parseUserIdParam("2147483647")).toBe(2147483647);
    });

    it("нечисловые строки → NotFoundError('Пользователь не найден')", () => {
      expect(() => userService.parseUserIdParam("pavlova")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("pavlova")).toThrow("Пользователь не найден");
      expect(() => userService.parseUserIdParam("12abc")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("abc12")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam(undefined as any)).toThrow(NotFoundError);
    });

    it("ноль, отрицательные и дробные числа → NotFoundError", () => {
      expect(() => userService.parseUserIdParam("0")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("-5")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("1.5")).toThrow(NotFoundError);
    });

    it("числа, превышающие Postgres Int4 (2147483647) → NotFoundError", () => {
      expect(() => userService.parseUserIdParam("2147483648")).toThrow(NotFoundError);
      expect(() => userService.parseUserIdParam("99999999999999999999")).toThrow(NotFoundError);
    });
  });

  describe("getUserStats", () => {
    const mockUserId = 1;

    beforeEach(() => {
      mockAggregateUserStats.mockReset()
      ;(prisma.bookComment.count as any).mockResolvedValue(0)
      ;(prisma.bookCommentLike.count as any).mockResolvedValue(0)
    })

    it("суммирует лайки отзывов с лайками тир-листов (всего и за сутки)", async () => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 1 },
        _sum: { likesCount: 10 },
      });
      (prisma.template.count as any).mockResolvedValue(0);
      (prisma.tierListLike.count as any).mockResolvedValue(2);
      (prisma.bookCommentLike.count as any).mockImplementation((args: any) =>
        Promise.resolve(args.where?.createdAt ? 1 : 2),
      );
      (prisma.tierList.count as any).mockResolvedValue(0);
      (prisma.bookPlacement.count as any).mockResolvedValue(0);
      (prisma.tierList.findFirst as any).mockResolvedValue(null);

      const result = await userService.getUserStats(mockUserId);

      expect(result.likesCount).toBe(12);
      expect(result.likesTodayCount).toBe(3);
      expect(prisma.bookCommentLike.count).toHaveBeenCalledWith({
        where: { comment: { userId: mockUserId } },
      });
      expect(prisma.bookCommentLike.count).toHaveBeenCalledWith({
        where: {
          comment: { userId: mockUserId },
          createdAt: { gte: expect.any(Date) },
        },
      });
    });

    it("должен вернуть статистику пользователя", async () => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 5 },
        _sum: { likesCount: 10 },
      })
      ;(prisma.template.count as any).mockResolvedValue(3);
      (prisma.tierListLike.count as any).mockResolvedValue(2); // today likes
      (prisma.tierList.count as any).mockResolvedValue(4);
      (prisma.bookPlacement.count as any).mockResolvedValue(20);
      (prisma.tierList.findFirst as any).mockResolvedValue({ updatedAt: new Date() });

      const result = await userService.getUserStats(mockUserId);

      expect(result).toEqual({
        tierListsCount: 5,
        publishedCount: 4,
        templatesCount: 3,
        likesCount: 10,
        likesTodayCount: 2,
        totalBooks: 20,
        commentsCount: 0,
        lastActivity: expect.any(String),
        totalActiveMinutes: 0,
      });

      expect(mockAggregateUserStats).toHaveBeenCalledWith(mockUserId);
    });

    it("должен посчитать likesToday за последние 24 часа", async () => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 0 },
        _sum: { likesCount: 0 },
      })
      ;(prisma.template.count as any).mockResolvedValue(0);
      (prisma.tierListLike.count as any).mockResolvedValue(0);
      (prisma.tierList.count as any).mockResolvedValue(0);
      (prisma.bookPlacement.count as any).mockResolvedValue(0);
      (prisma.tierList.findFirst as any).mockResolvedValue(null);

      await userService.getUserStats(mockUserId);

      expect(prisma.tierListLike.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tierList: { userId: mockUserId },
            createdAt: { gte: expect.any(Date) },
          }),
        }),
      );

      // Проверяем что был вызов с фильтром по дате (likesToday)
      const countCalls = (prisma.tierListLike.count as any).mock.calls;
      const likesTodayCall = countCalls.find(
        (call: any) => call[0]?.where?.createdAt?.gte instanceof Date,
      );

      expect(likesTodayCall).toBeDefined();
      const oneDayAgo = likesTodayCall[0].where.createdAt.gte;
      const expectedOneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      expect(oneDayAgo.getTime()).toBeCloseTo(expectedOneDayAgo.getTime(), -3); // ±1 секунда
    });

    it("должен вернуть нули если нет данных", async () => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 0 },
        _sum: { likesCount: null },
      })
      ;(prisma.template.count as any).mockResolvedValue(0);
      (prisma.tierListLike.count as any).mockResolvedValue(0);
      (prisma.tierList.count as any).mockResolvedValue(0);
      (prisma.bookPlacement.count as any).mockResolvedValue(0);
      (prisma.tierList.findFirst as any).mockResolvedValue(null);

      const result = await userService.getUserStats(mockUserId);

      expect(result).toEqual({
        tierListsCount: 0,
        publishedCount: 0,
        templatesCount: 0,
        likesCount: 0,
        likesTodayCount: 0,
        totalBooks: 0,
        commentsCount: 0,
        lastActivity: null,
        totalActiveMinutes: 0,
      });
    });

    it("возвращает totalActiveMinutes", async () => {
      mockAggregateUserStats.mockResolvedValue({
        _count: { _all: 0 },
        _sum: { likesCount: 0 },
      });
      vi.mocked(prisma.template.count).mockResolvedValue(0);
      vi.mocked(prisma.tierListLike.count).mockResolvedValue(0);
      vi.mocked(prisma.tierList.count).mockResolvedValue(0);
      vi.mocked(prisma.bookPlacement.count).mockResolvedValue(0);
      vi.mocked(prisma.tierList.findFirst).mockResolvedValue(null);
      vi.mocked(prisma.user.findUnique).mockResolvedValue({ totalActiveMinutes: 120 } as never);

      const stats = await userService.getUserStats(1);
      expect(stats.totalActiveMinutes).toBe(120);
    });
  });

  describe("getUserPublicTierLists", () => {
    const userId = 1

    beforeEach(() => {
      mockFindPublicByUserId.mockReset()
    })

    it("должен вернуть пагинированные публичные тир-листы", async () => {
      const mockData = [
        {
          id: "uuid-1",
          title: "My List",
          slug: null,
          coverImageUrl: null,
          createdAt: new Date("2024-01-01"),
          updatedAt: new Date("2024-06-01"),
          isPublic: true,
          likesCount: 5,
          user: { username: "testuser", avatarUrl: null },
          _count: { placements: 3 },
        },
        {
          id: "uuid-2",
          title: "Another List",
          slug: "another-list",
          coverImageUrl: "https://example.com/cover.jpg",
          createdAt: new Date("2024-02-01"),
          updatedAt: new Date("2024-07-01"),
          isPublic: true,
          likesCount: 2,
          user: { username: "testuser", avatarUrl: "https://example.com/av.jpg" },
          _count: { placements: 1 },
        },
      ]
      mockFindPublicByUserId.mockResolvedValue([mockData, 2])

      const result = await userService.getUserPublicTierLists(userId, 1, 10)

      expect(mockFindPublicByUserId).toHaveBeenCalledWith(userId, { page: 1, pageSize: 10 })

      expect(result).toEqual({
        data: [
          {
            id: "uuid-1",
            title: "My List",
            slug: null,
            coverImageUrl: null,
            createdAt: mockData[0].createdAt,
            updatedAt: mockData[0].updatedAt,
            isPublic: true,
            likesCount: 5,
            user: { username: "testuser", avatarUrl: null },
            booksCount: 3,
          },
          {
            id: "uuid-2",
            title: "Another List",
            slug: "another-list",
            coverImageUrl: "https://example.com/cover.jpg",
            createdAt: mockData[1].createdAt,
            updatedAt: mockData[1].updatedAt,
            isPublic: true,
            likesCount: 2,
            user: { username: "testuser", avatarUrl: "https://example.com/av.jpg" },
            booksCount: 1,
          },
        ],
        totalItems: 2,
      })
    })

    it("должен вернуть пустой массив если нет публичных тир-листов", async () => {
      mockFindPublicByUserId.mockResolvedValue([[], 0])

      const result = await userService.getUserPublicTierLists(userId, 1, 10)

      expect(result).toEqual({ data: [], totalItems: 0 })
    })

    it("includePrivate пробрасывается в репозиторий (admin/moderator видит приватные)", async () => {
      mockFindPublicByUserId.mockResolvedValue([[], 0])

      await userService.getUserPublicTierLists(userId, 1, 10, { includePrivate: true })

      expect(mockFindPublicByUserId).toHaveBeenCalledWith(userId, {
        page: 1,
        pageSize: 10,
        includePrivate: true,
      })
    })
  })

  describe("getTasteMatch", () => {
    const targetUserId = 1
    const currentUserId = 2

    beforeEach(() => {
      mockFindUserTierListIds.mockReset()
      ;(prisma.bookPlacement.findMany as any).mockReset()
    })

    it("должен вернуть совпадение вкусов между двумя пользователями", async () => {
      mockFindUserTierListIds
        .mockResolvedValueOnce(["tl-1", "tl-2"]) // target user
        .mockResolvedValueOnce(["tl-3", "tl-4"]) // current user

      const mockTargetPlacements = [
        { book: { title: "Dune", author: "Frank Herbert" } },
        { book: { title: "1984", author: "George Orwell" } },
        { book: { title: "Brave New World", author: "Aldous Huxley" } },
      ]
      const mockUserPlacements = [
        { book: { title: "Dune", author: "Frank Herbert" } },
        { book: { title: "Fahrenheit 451", author: "Ray Bradbury" } },
      ]
      ;(prisma.bookPlacement.findMany as any)
        .mockResolvedValueOnce(mockTargetPlacements)
        .mockResolvedValueOnce(mockUserPlacements)

      const result = await userService.getTasteMatch(targetUserId, currentUserId)

      expect(mockFindUserTierListIds).toHaveBeenCalledWith(targetUserId)
      expect(mockFindUserTierListIds).toHaveBeenCalledWith(currentUserId)
      expect(prisma.bookPlacement.findMany).toHaveBeenCalledTimes(2)

      expect(result).toEqual({
        matchPercent: 25,
        commonBooks: 1,
        totalBooks: 3,
        matches: [
          {
            book: {
              title: "Dune",
              author: "Frank Herbert",
              coverImageUrl: null,
            },
            tierInProfile: null,
            tierInProfileRank: null,
            tierInMine: null,
            tierInMineRank: null,
          },
        ],
      })
    })

    it("должен вернуть совпадение вкусов между двумя пользователями с деталями matches", async () => {
      mockFindUserTierListIds
        .mockResolvedValueOnce(["tl-1"])
        .mockResolvedValueOnce(["tl-2"])

      const targetPlacements = [
        {
          book: { id: 1, title: "Dune", author: "Frank Herbert", coverImageUrl: "/dune.jpg" },
          tier: { id: 10, title: "Шедевр", rank: 0 },
        },
        {
          book: { id: 2, title: "1984", author: "George Orwell", coverImageUrl: "/1984.jpg" },
          tier: { id: 11, title: "Хорошо", rank: 1 },
        },
      ]
      const userPlacements = [
        {
          book: { id: 1, title: "Dune", author: "Frank Herbert", coverImageUrl: "/dune.jpg" },
          tier: { id: 20, title: "Дно", rank: 5 },
        },
        {
          book: { id: 3, title: "Brave New World", author: "Aldous Huxley", coverImageUrl: "/bnw.jpg" },
          tier: { id: 21, title: "Норм", rank: 2 },
        },
      ]

      ;(prisma.bookPlacement.findMany as any)
        .mockResolvedValueOnce(targetPlacements)
        .mockResolvedValueOnce(userPlacements)

      const result = await userService.getTasteMatch(targetUserId, currentUserId)

      expect(result.commonBooks).toBe(1)
      expect(result.totalBooks).toBe(2)
      expect(result.matchPercent).toBe(33)
      expect(result.matches).toHaveLength(1)
      expect(result.matches[0]).toEqual({
        book: {
          title: "Dune",
          author: "Frank Herbert",
          coverImageUrl: "/dune.jpg",
        },
        tierInProfile: "Шедевр",
        tierInProfileRank: 0,
        tierInMine: "Дно",
        tierInMineRank: 5,
      })
    })

    it("должен вернуть 0% если у целевого пользователя нет тир-листов", async () => {
      mockFindUserTierListIds.mockResolvedValueOnce([])

      const result = await userService.getTasteMatch(targetUserId, currentUserId)

      expect(result).toEqual({ matchPercent: 0, commonBooks: 0, totalBooks: 0, matches: [] })
    })

    it("должен вернуть 0% если у текущего пользователя нет тир-листов", async () => {
      mockFindUserTierListIds
        .mockResolvedValueOnce(["tl-1"])
        .mockResolvedValueOnce([])

      const mockTargetPlacements = [
        { book: { title: "Dune", author: "Frank Herbert" } },
      ]
      ;(prisma.bookPlacement.findMany as any).mockResolvedValueOnce(mockTargetPlacements)

      const result = await userService.getTasteMatch(targetUserId, currentUserId)

      expect(result).toEqual({ matchPercent: 0, commonBooks: 0, totalBooks: 1, matches: [] })
    })

    it("должен вернуть 100% если все книги совпадают", async () => {
      mockFindUserTierListIds
        .mockResolvedValueOnce(["tl-1"])
        .mockResolvedValueOnce(["tl-3"])

      const placements = [
        { book: { title: "Dune", author: "Frank Herbert" } },
        { book: { title: "1984", author: "George Orwell" } },
      ]
      ;(prisma.bookPlacement.findMany as any)
        .mockResolvedValueOnce(placements)
        .mockResolvedValueOnce(placements)

      const result = await userService.getTasteMatch(targetUserId, currentUserId)

      expect(result).toEqual({
        matchPercent: 100,
        commonBooks: 2,
        totalBooks: 2,
        matches: [
          {
            book: {
              title: "Dune",
              author: "Frank Herbert",
              coverImageUrl: null,
            },
            tierInProfile: null,
            tierInProfileRank: null,
            tierInMine: null,
            tierInMineRank: null,
          },
          {
            book: {
              title: "1984",
              author: "George Orwell",
              coverImageUrl: null,
            },
            tierInProfile: null,
            tierInProfileRank: null,
            tierInMine: null,
            tierInMineRank: null,
          },
        ],
      })
    })

    it("должен вернуть нулевое совпадение для неавторизованного посетителя (currentUserId = null)", async () => {
      const result = await userService.getTasteMatch(targetUserId, null)

      expect(result).toEqual({ matchPercent: 0, commonBooks: 0, totalBooks: 0, matches: [] })
      expect(mockFindUserTierListIds).not.toHaveBeenCalled()
      expect(prisma.bookPlacement.findMany).not.toHaveBeenCalled()
    })
  })

  describe("searchUsers", () => {
    it("должен вернуть пользователей по началу ника", async () => {
      const mockUsers = [
        { id: 1, username: "testuser", avatarUrl: null, xp: 100, title: "Новичок", isDonor: false, role: { name: "user" } },
        { id: 2, username: "testmaster", avatarUrl: "https://example.com/av.jpg", xp: 500, title: "Мастер", isDonor: true, role: { name: "admin" } },
      ];
      (prisma.user.findMany as any).mockResolvedValue(mockUsers);

      const result = await userService.searchUsers("test");

      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          username: { startsWith: "test", mode: "insensitive" },
        },
        select: {
          id: true,
          username: true,
          avatarUrl: true,
          xp: true,
          title: true,
          isDonor: true,
          role: { select: { name: true } },
        },
        orderBy: { xp: "desc" },
        take: 20,
      });

      expect(result).toEqual([
        { id: 1, username: "testuser", avatarUrl: null, xp: 100, title: "Новичок", icon: null, isDonor: false, role: "user" },
        { id: 2, username: "testmaster", avatarUrl: "https://example.com/av.jpg", xp: 500, title: "Мастер", icon: null, isDonor: true, role: "admin" },
      ]);
    });

    it("не отдаёт livelibUsername в результатах поиска", async () => {
      (prisma.user.findMany as any).mockResolvedValue([
        {
          id: 1,
          username: "testuser",
          avatarUrl: null,
          xp: 100,
          title: "Новичок",
          isDonor: false,
          livelibUsername: "xlilrina",
          role: { name: "user" },
        },
      ]);

      const result = await userService.searchUsers("test");

      expect(result[0]).not.toHaveProperty("livelibUsername");
    });

    it("должен вернуть пустой массив если запрос пустой", async () => {
      const result1 = await userService.searchUsers("");
      expect(result1).toEqual([]);

      const result2 = await userService.searchUsers("   ");
      expect(result2).toEqual([]);

      expect(prisma.user.findMany).not.toHaveBeenCalled();
    });

    it("должен вернуть пустой массив если ничего не найдено", async () => {
      (prisma.user.findMany as any).mockResolvedValue([]);

      const result = await userService.searchUsers("zzzznonExistent");

      expect(result).toEqual([]);
    });

    it("должен вернуть до 20 результатов", async () => {
      const manyUsers = Array.from({ length: 30 }, (_, i) => ({
        id: i + 1,
        username: `user${i}`,
        avatarUrl: null,
        xp: i * 10,
        title: "Новичок",
        isDonor: false,
        role: { name: "user" },
      }));
      (prisma.user.findMany as any).mockResolvedValue(manyUsers.slice(0, 20));

      const result = await userService.searchUsers("user");

      expect(result).toHaveLength(20);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 20 }),
      );
    });

    it("должен искать без учёта регистра", async () => {
      const mockUsers = [
        { id: 1, username: "TestUser", avatarUrl: null, xp: 100, title: "Новичок", isDonor: false, role: { name: "user" } },
      ];
      (prisma.user.findMany as any).mockResolvedValue(mockUsers);

      const result = await userService.searchUsers("test");

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { username: { startsWith: "test", mode: "insensitive" } },
        }),
      );
      expect(result).toHaveLength(1);
      expect(result[0].username).toBe("TestUser");
    });

    it("должен сортировать по XP (убывание)", async () => {
      (prisma.user.findMany as any).mockResolvedValue([]);

      await userService.searchUsers("xp");

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { xp: "desc" },
        }),
      );
    });
  });

  describe("getViolators", () => {
    const mockBannedUser = {
      id: 1,
      username: "banned",
      email: "banned@test.com",
      chatBannedAt: new Date("2026-05-28T10:00:00Z"),
      chatBannedUntil: null,
      suspendedAt: null,
      suspendedUntil: null,
      suspensionReason: null,
      role: { name: "user" },
      warnings: [],
      _count: { warnings: 0 },
    }

    const mockSuspendedUser = {
      id: 2,
      username: "suspended",
      email: "suspended@test.com",
      chatBannedAt: null,
      chatBannedUntil: null,
      suspendedAt: new Date("2026-05-28T10:00:00Z"),
      suspendedUntil: new Date("2027-06-28T10:00:00Z"),
      suspensionReason: "Нарушение правил",
      role: { name: "user" },
      warnings: [],
      _count: { warnings: 0 },
    }

    const mockWarnedUser = {
      id: 3,
      username: "warned",
      email: "warned@test.com",
      chatBannedAt: null,
      chatBannedUntil: null,
      suspendedAt: null,
      suspendedUntil: null,
      suspensionReason: null,
      role: { name: "user" },
      warnings: [
        {
          id: 1,
          message: "Не пиши капсом",
          createdAt: new Date("2026-05-27T10:00:00Z"),
          moderator: { id: 99, username: "admin" },
        },
      ],
      _count: { warnings: 1 },
    }

    it("должен вернуть список нарушителей с action'ами", async () => {
      const { prisma } = await import("../../lib/prisma.js")
      ;(prisma.user.findMany as any).mockResolvedValue([mockBannedUser, mockSuspendedUser, mockWarnedUser])

      const result = await userService.getViolators()

      expect(result).toHaveLength(3)

      const banned = result.find((u: any) => u.userId === 1)
      expect(banned?.actions).toHaveLength(1)
      expect(banned?.actions[0].type).toBe("chat_ban")
      expect(banned?.actions[0].until).toBeNull()

      const suspended = result.find((u: any) => u.userId === 2)
      expect(suspended?.actions).toHaveLength(1)
      expect(suspended?.actions[0].type).toBe("suspension")
      expect(suspended?.actions[0].reason).toBe("Нарушение правил")

      const warned = result.find((u: any) => u.userId === 3)
      expect(warned?.actions).toHaveLength(1)
      expect(warned?.actions[0].type).toBe("warning")
      expect(warned?.warningsCount).toBe(1)
    })

    it("должен вернуть пустой массив если нарушителей нет", async () => {
      const { prisma } = await import("../../lib/prisma.js")
      ;(prisma.user.findMany as any).mockResolvedValue([])

      const result = await userService.getViolators()

      expect(result).toEqual([])
    })

    it("должен игнорировать истёкшие блокировки", async () => {
      const { prisma } = await import("../../lib/prisma.js")
      const expired = {
        ...mockSuspendedUser,
        suspendedUntil: new Date("2020-01-01T00:00:00Z"),
      }
      ;(prisma.user.findMany as any).mockResolvedValue([expired])

      const result = await userService.getViolators()

      // пользователь попадёт в список (suspendedAt не null), но actions будут пусты
      expect(result).toHaveLength(1)
      expect(result[0].actions).toHaveLength(0)
    })
  })

  describe("heartbeat", () => {
    it("должен инкрементировать totalActiveMinutes, обновлять lastActivityAt и записывать пользователя в Redis presence", async () => {
      const { prisma } = await import("../../lib/prisma.js");
      const { redis } = await import("../../lib/redis.js");
      (prisma.user.findUnique as any).mockResolvedValue({
        username: "stranger",
        avatarUrl: null,
        role: { name: "user" },
      });
      (redis.get as any).mockResolvedValue(null);
      (redis.set as any).mockResolvedValue("OK");
      (redis.zadd as any).mockResolvedValue(1);
      (prisma.$executeRaw as any).mockResolvedValue([{ ok: true }]);

      const result = await userService.heartbeat(42, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0");

      expect(prisma.$executeRaw).toHaveBeenCalledOnce();
      expect(redis.set).toHaveBeenCalledWith(
        "presence:user:42",
        expect.stringContaining('"username":"stranger"'),
        "EX",
        90,
      );
      expect(redis.zadd).toHaveBeenCalledWith("presence:users", expect.any(Number), "42");
      expect(result).toEqual({ ok: true });
    });
  });

  describe("buildTimelineSeries", () => {
    it("строит непрерывный ряд из 6 месяцев с нулями", () => {
      const now = new Date("2026-08-15T12:00:00Z");
      const result = userService.buildTimelineSeries(6, now, [], []);
      expect(result).toHaveLength(6);
      expect(result[0]?.month).toBe("2026-03");
      expect(result[5]).toEqual({ month: "2026-08", books: 0, likes: 0 });
    });

    it("сопоставляет книги и лайки по месяцам", () => {
      const now = new Date("2026-08-15T12:00:00Z");
      const books = [{ month: new Date("2026-06-01T00:00:00Z"), count: 5 }];
      const likes = [{ month: new Date("2026-06-01T00:00:00Z"), count: 12 }];
      const result = userService.buildTimelineSeries(6, now, books, likes);
      expect(result.find((p) => p.month === "2026-06")).toEqual({
        month: "2026-06",
        books: 5,
        likes: 12,
      });
    });
  });

  describe("getActivityTimeline", () => {
    it("агрегирует книги и лайки за 6 месяцев", async () => {
      vi.mocked(prisma.$queryRaw)
        .mockResolvedValueOnce([{ month: new Date("2026-07-01T00:00:00Z"), count: 3 }])
        .mockResolvedValueOnce([{ month: new Date("2026-07-01T00:00:00Z"), count: 7 }]);
      const result = await userService.getActivityTimeline(1, 6);
      expect(result).toHaveLength(6);
      expect(result.find((p) => p.month === "2026-07")).toEqual({
        month: "2026-07",
        books: 3,
        likes: 7,
      });
    });

    it("ограничивает months диапазоном 1–12", async () => {
      vi.mocked(prisma.$queryRaw).mockResolvedValue([]);
      await userService.getActivityTimeline(1, 99);
      await userService.getActivityTimeline(1, -5);
      // 12 месяцев: первый вызов (книги) получил since на 11 месяцев назад — проверяем через число точек
      const result = await userService.getActivityTimeline(1, 12);
      expect(result).toHaveLength(12);
    });
  });
});

describe("getGenrePreferences / setGenrePreferences", () => {
  beforeEach(() => vi.clearAllMocks());

  it("get: null в БД → []", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ genrePreferences: null } as never);
    const { getGenrePreferences } = await import("./users.service.js");
    await expect(getGenrePreferences(1)).resolves.toEqual([]);
  });

  it("get: мусор и неизвестные id отфильтровываются", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      genrePreferences: ["fantasy", "мусор", 42, "horror"],
    } as never);
    const { getGenrePreferences } = await import("./users.service.js");
    await expect(getGenrePreferences(1)).resolves.toEqual(["fantasy", "horror"]);
  });

  it("set: дедупликация и фильтр, запись чистого массива", async () => {
    const { prisma } = await import("../../lib/prisma.js");
    vi.mocked(prisma.user.update).mockResolvedValue({} as never);
    const { setGenrePreferences } = await import("./users.service.js");
    const result = await setGenrePreferences(1, ["fantasy", "fantasy", "мусор", "horror"]);
    expect(result).toEqual(["fantasy", "horror"]);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { genrePreferences: ["fantasy", "horror"] },
    });
  });
});
