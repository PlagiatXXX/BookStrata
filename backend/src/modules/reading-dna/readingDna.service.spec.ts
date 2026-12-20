import { describe, it, expect, vi, beforeEach } from "vitest";

const { bookTx, resolveSharedBook, findOrCreate } = vi.hoisted(() => ({
  bookTx: {},
  resolveSharedBook: vi.fn(),
  findOrCreate: vi.fn(),
}));
vi.mock("../books/sharedBook.service.js", () => ({ resolveSharedBook }));
vi.mock("../authors/authors.service.js", () => ({
  createAuthorService: () => ({ findOrCreate }),
}));
// Пост-обработка обложек ходит в сеть/S3 — в юнит-тестах не нужна
vi.mock("../../lib/external-covers.js", () => ({
  migrateBookCoversByIds: vi.fn(async () => {}),
}));

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    readingDna: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
    },
    readingDnaDuel: {
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    book: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn((run) => run(bookTx)),
  },
}));

import { prisma } from "../../lib/prisma.js";
import {
  previewDna,
  saveDna,
  getTicket,
  conductDuel,
  findTwins,
  incrementShareCount,
  getTicketDuels,
  getPublicTickets,
  getAdminTickets,
} from "./readingDna.service.js";
import type { ReadingDnaInput } from "./readingDna.schema.js";

describe("readingDna.service", () => {
  const sampleInput: ReadingDnaInput = {
    axes: {
      storyFocus: 85,
      emotionalWeight: 80,
      pace: 70,
      darkness: 60,
      scope: 75,
      complexity: 90,
    },
    favoriteBooks: [
      { title: "Улисс", author: "Дж. Джойс", bookId: 101 },
      { title: "Игра в бисер", author: "Г. Гессе", bookId: 102 },
      { title: "Имя розы", author: "У. Эко" },
    ],
    kryptoniteBook: { title: "Сумерки", author: "С. Майер", bookId: 999 },
    likedGenres: ["Философия", "Классика"],
    dislikedGenres: ["Бульварный детектив"],
    favoriteAuthors: ["Джойс", "Гессе", "Эко"],
    customName: "Интеллектуал",
    theme: "dark",
    guestToken: "guest-token-123",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resolveSharedBook.mockResolvedValue({ id: 777 });
    findOrCreate.mockResolvedValue({ id: 31 });
  });

  describe("previewDna", () => {
    it("генерирует превью билета без сохранения в базу данных", async () => {
      const preview = await previewDna(sampleInput);

      expect(preview.archetype).toBe("meaning-architect");
      expect(preview.archetypeName).toBe("Архитектор смыслов");
      expect(preview.motto).toContain("препарирования");
      expect(preview.axes.complexity).toBe(90);
      expect(prisma.readingDna.create).not.toHaveBeenCalled();
    });
  });

  describe("saveDna", () => {
    it("сохраняет профиль в БД и генерирует уникальный номер билета BS-XXXX-X", async () => {
      const mockCreatedRecord = {
        id: 1,
        userId: 42,
        guestToken: null,
        ticketNumber: "BS-7492-A",
        customName: "Интеллектуал",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        archetypeDesc: "Интеллектуальная проза...",
        motto: "Книга — инструмент...",
        storyFocus: 85,
        emotionalWeight: 80,
        pace: 70,
        darkness: 60,
        scope: 75,
        complexity: 90,
        favoriteBooks: sampleInput.favoriteBooks,
        kryptoniteBook: sampleInput.kryptoniteBook,
        favoriteBookIds: [101, 102],
        kryptoniteBookId: 999,
        likedGenres: ["Философия", "Классика"],
        dislikedGenres: ["Бульварный детектив"],
        favoriteAuthors: ["Джойс", "Гессе", "Эко"],
        theme: "dark",
        shareUrl: "https://bookstrata.ru/reading-dna?ticket=BS-7492-A",
        shortCode: "7492A",
        qrCodeUrl: null,
        ticketImageUrl: null,
        isPublic: true,
        viewsCount: 0,
        shareCount: 0,
        duelsCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(null);
      (prisma.readingDna.create as any).mockResolvedValue(mockCreatedRecord);

      const saved = await saveDna(sampleInput, 42);

      expect(saved.ticketNumber).toBe("BS-7492-A");
      expect(saved.archetype).toBe("meaning-architect");
      expect(saved.axes.storyFocus).toBe(85);
    });

    it("автоматически связывает существующие книги или регистрирует новые книги в каталоге", async () => {
      const inputWithNewBooks: ReadingDnaInput = {
        ...sampleInput,
        favoriteBooks: [
          { title: "Существующая книга", author: "Известный Автор" },
          {
            title: "Новая редкая книга",
            author: "Новый Автор",
            coverImageUrl: "https://gbooks.com/cover.jpg",
          },
        ],
        kryptoniteBook: null,
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(null);
      resolveSharedBook
        .mockResolvedValueOnce({ id: 555 })
        .mockResolvedValueOnce({ id: 777 });
      (prisma.readingDna.create as any).mockImplementation(({ data }: any) =>
        Promise.resolve({
          ...data,
          id: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );

      const saved = await saveDna(inputWithNewBooks, 42);

      expect(resolveSharedBook).toHaveBeenCalledWith(bookTx, 42, {
        title: "Новая редкая книга",
        author: "Новый Автор",
        authorId: 31,
        coverImageUrl: "https://gbooks.com/cover.jpg",
      });
      expect(prisma.book.create).not.toHaveBeenCalled();
      expect(saved.favoriteBooks[0]?.bookId).toBe(555);
      expect(saved.favoriteBooks[1]?.bookId).toBe(777);
      expect(prisma.readingDna.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            favoriteBookIds: [555, 777],
          }),
        }),
      );
    });

    it("передаёт null для гостя и привязывает криптонит без выдуманного внешнего ID", async () => {
      (prisma.readingDna.findUnique as any).mockResolvedValue(null);
      (prisma.readingDna.create as any).mockImplementation(({ data }: any) => ({
        ...data,
        id: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
      resolveSharedBook.mockResolvedValueOnce({ id: 456 });

      await saveDna({
        ...sampleInput,
        favoriteBooks: sampleInput.favoriteBooks.map((book, i) => ({
          ...book,
          bookId: i + 1,
        })),
        kryptoniteBook: { title: "Без автора" },
      });

      expect(resolveSharedBook).toHaveBeenCalledExactlyOnceWith(bookTx, null, {
        title: "Без автора",
        author: null,
        authorId: null,
        coverImageUrl: "",
      });
      expect(findOrCreate).not.toHaveBeenCalled();
      expect(prisma.readingDna.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          favoriteBookIds: [1, 2, 3],
          kryptoniteBookId: 456,
        }),
      });
    });

    it("при повторном сохранении зарегистрированного пользователя сохраняет исходный ticketNumber", async () => {
      const existingRecord = {
        id: 77,
        userId: 42,
        guestToken: null,
        ticketNumber: "BS-1111-Z",
        customName: "Фёдор",
        archetype: "ancient-chronicler",
        archetypeName: "Летописец",
        archetypeDesc: "Старое описание",
        motto: "Старый девиз",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: [],
        kryptoniteBook: null,
        favoriteBookIds: [],
        kryptoniteBookId: null,
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        theme: "craft",
        shareUrl: "https://bookstrata.ru/reading-dna?ticket=BS-1111-Z",
        shortCode: "1111Z",
        qrCodeUrl: null,
        ticketImageUrl: null,
        isPublic: true,
        viewsCount: 10,
        shareCount: 2,
        duelsCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(existingRecord);
      (prisma.readingDna.update as any).mockImplementation(({ data }: any) =>
        Promise.resolve({
          ...existingRecord,
          ...data,
          ticketNumber: existingRecord.ticketNumber,
          shareUrl: existingRecord.shareUrl,
          shortCode: existingRecord.shortCode,
        }),
      );

      const updated = await saveDna(sampleInput, 42);

      expect(prisma.readingDna.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 77 },
          data: expect.not.objectContaining({
            ticketNumber: expect.anything(),
          }),
        }),
      );
      expect(updated.ticketNumber).toBe("BS-1111-Z");
      expect(updated.shareUrl).toBe(
        "https://bookstrata.ru/reading-dna?ticket=BS-1111-Z",
      );
      expect(updated.axes.storyFocus).toBe(85);
      expect(prisma.readingDna.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            retestCount: { increment: 1 },
          }),
        }),
      );
    });

    it("перекалибровка инкрементит profileVersion вместе с retestCount", async () => {
      const existingRecord = {
        id: 7,
        userId: 42,
        retestCount: 0,
        profileVersion: 1,
        ticketNumber: "BS-1111-Z",
        customName: "Фёдор",
        archetype: "ancient-chronicler",
        archetypeName: "Летописец",
        archetypeDesc: "Старое описание",
        motto: "Старый девиз",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: [],
        kryptoniteBook: null,
        favoriteBookIds: [],
        kryptoniteBookId: null,
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        theme: "craft",
        shareUrl: "https://bookstrata.ru/reading-dna?ticket=BS-1111-Z",
        shortCode: "1111Z",
        qrCodeUrl: null,
        ticketImageUrl: null,
        isPublic: true,
        viewsCount: 10,
        shareCount: 2,
        duelsCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(existingRecord);
      (prisma.readingDna.update as any).mockImplementation(({ data }: any) =>
        Promise.resolve({
          ...existingRecord,
          ...data,
          ticketNumber: existingRecord.ticketNumber,
          shareUrl: existingRecord.shareUrl,
          shortCode: existingRecord.shortCode,
        }),
      );

      await saveDna(sampleInput, 42);

      expect(prisma.readingDna.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            retestCount: { increment: 1 },
            profileVersion: { increment: 1 },
          }),
        }),
      );
    });

    it("запрещает перекалибровку при исчерпании лимита 3 попыток на аккаунт", async () => {
      const existingRecord = {
        id: 77,
        userId: 42,
        retestCount: 3,
        ticketNumber: "BS-1111-Z",
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(existingRecord);

      await expect(saveDna(sampleInput, 42)).rejects.toThrow(
        "Лимит повторных калибровок исчерпан",
      );
      expect(prisma.readingDna.update).not.toHaveBeenCalled();
    });

    it("запрещает повторную калибровку гостю без авторизации", async () => {
      const existingGuest = {
        id: 88,
        userId: null,
        guestToken: "guest-token-123",
        ticketNumber: "BS-2222-G",
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(existingGuest);

      await expect(saveDna(sampleInput, undefined)).rejects.toThrow(
        "Для повторной калибровки билета необходимо войти или зарегистрироваться",
      );
      expect(prisma.readingDna.update).not.toHaveBeenCalled();
    });
  });

  describe("getTicket", () => {
    it("находит билет по ticketNumber и инкрементирует просмотры", async () => {
      const mockRecord = {
        id: 1,
        userId: null,
        guestToken: "guest-token-123",
        ticketNumber: "BS-7492-A",
        customName: "Аноним",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        archetypeDesc: "Описание",
        motto: "Манифест",
        storyFocus: 85,
        emotionalWeight: 80,
        pace: 70,
        darkness: 60,
        scope: 75,
        complexity: 90,
        favoriteBooks: sampleInput.favoriteBooks,
        kryptoniteBook: sampleInput.kryptoniteBook,
        favoriteBookIds: [101, 102],
        kryptoniteBookId: 999,
        likedGenres: ["Классика"],
        dislikedGenres: [],
        favoriteAuthors: [],
        theme: "dark",
        shareUrl: "https://bookstrata.ru/reading-dna?ticket=BS-7492-A",
        shortCode: "7492A",
        qrCodeUrl: null,
        ticketImageUrl: null,
        isPublic: true,
        viewsCount: 5,
        shareCount: 1,
        duelsCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      (prisma.readingDna.findFirst as any).mockResolvedValue(mockRecord);
      (prisma.readingDna.findUnique as any).mockResolvedValue(mockRecord);
      (prisma.readingDna.update as any).mockResolvedValue({
        ...mockRecord,
        viewsCount: 6,
      });

      const ticket = await getTicket("BS-7492-A");

      expect(ticket).not.toBeNull();
      expect(ticket?.ticketNumber).toBe("BS-7492-A");
      expect(prisma.readingDna.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { viewsCount: { increment: 1 } },
      });
    });

    it("возвращает null, если билет не найден", async () => {
      (prisma.readingDna.findUnique as any).mockResolvedValue(null);
      (prisma.readingDna.findFirst as any).mockResolvedValue(null);

      const ticket = await getTicket("BS-UNKNOWN");
      expect(ticket).toBeNull();
    });
  });

  describe("conductDuel", () => {
    it("рассчитывает результат дуэли и сохраняет запись в БД", async () => {
      const mockTarget = {
        id: 1,
        ticketNumber: "BS-7492-A",
        storyFocus: 85,
        emotionalWeight: 80,
        pace: 70,
        darkness: 60,
        scope: 75,
        complexity: 90,
        favoriteBooks: sampleInput.favoriteBooks,
        kryptoniteBook: sampleInput.kryptoniteBook,
        likedGenres: sampleInput.likedGenres,
        dislikedGenres: sampleInput.dislikedGenres,
        favoriteAuthors: sampleInput.favoriteAuthors,
        theme: "dark",
      };

      (prisma.readingDna.findUnique as any).mockResolvedValue(mockTarget);
      (prisma.readingDnaDuel.create as any).mockResolvedValue({ id: 10 });
      (prisma.readingDna.update as any).mockResolvedValue({});

      const duelResult = await conductDuel({
        targetTicketNumber: "BS-7492-A",
        challengerName: "Читатель2",
        challengerDna: sampleInput,
      });

      expect(duelResult.compatibility).toBeGreaterThanOrEqual(95);
      expect(prisma.readingDnaDuel.create).toHaveBeenCalled();
      expect(prisma.readingDna.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { duelsCount: { increment: 1 } },
      });
    });

    it("если между билетами уже есть запись дуэли — обновляет её, не создавая дубликат", async () => {
      const mockTarget = {
        id: 1,
        ticketNumber: "BS-7492-A",
        storyFocus: 85,
        emotionalWeight: 80,
        pace: 70,
        darkness: 60,
        scope: 75,
        complexity: 90,
        favoriteBooks: sampleInput.favoriteBooks,
        kryptoniteBook: sampleInput.kryptoniteBook,
        likedGenres: sampleInput.likedGenres,
        dislikedGenres: sampleInput.dislikedGenres,
        favoriteAuthors: sampleInput.favoriteAuthors,
        theme: "dark",
      };

      const mockChallenger = {
        id: 2,
        ticketNumber: "BS-2222-B",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: sampleInput.favoriteBooks,
        kryptoniteBook: null,
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        theme: "craft",
      };

      (prisma.readingDna.findUnique as any)
        .mockResolvedValueOnce(mockTarget)
        .mockResolvedValueOnce(mockChallenger);

      (prisma.readingDnaDuel.findFirst as any).mockResolvedValueOnce({
        id: 99,
      });
      (prisma.readingDnaDuel.update as any).mockResolvedValue({});

      await conductDuel({
        targetTicketNumber: "BS-7492-A",
        challengerTicketNumber: "BS-2222-B",
      });

      expect(prisma.readingDnaDuel.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 99 },
          data: expect.objectContaining({ compatibility: expect.any(Number) }),
        }),
      );
      expect(prisma.readingDnaDuel.create).not.toHaveBeenCalled();
    });
  });

  describe("findTwins (nearest-neighbour)", () => {
    const mockCurrentTicket = {
      id: 10,
      ticketNumber: "BS-1000-A",
      archetype: "dark-archivist",
      archetypeName: "Хранитель запретных фолиантов",
      archetypeDesc: "Описание",
      motto: "Цитата",
      storyFocus: 60,
      emotionalWeight: 80,
      pace: 40,
      darkness: 90,
      scope: 50,
      complexity: 70,
      favoriteBooks: [
        { title: "Книга 1" },
        { title: "Книга 2" },
        { title: "Книга 3" },
      ],
      kryptoniteBook: null,
      likedGenres: ["Классика"],
      dislikedGenres: ["Детектив"],
      favoriteAuthors: ["Автор 1"],
      theme: "dark",
      isPublic: true,
      shareUrl: null,
      shortCode: null,
      qrCodeUrl: null,
      ticketImageUrl: null,
      viewsCount: 0,
      shareCount: 0,
      duelsCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it("запрашивает кандидатов с фильтром по окну осей ±30, isPublic: true и id != current.id", async () => {
      (prisma.readingDna.findUnique as any).mockResolvedValue(
        mockCurrentTicket,
      );
      (prisma.readingDna.findMany as any).mockResolvedValue([]);

      await findTwins("BS-1000-A", 5);

      expect(prisma.readingDna.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isPublic: true,
            id: { not: 10 },
            storyFocus: { gte: 30, lte: 90 },
            emotionalWeight: { gte: 50, lte: 100 },
            pace: { gte: 10, lte: 70 },
            darkness: { gte: 60, lte: 100 },
            scope: { gte: 20, lte: 80 },
            complexity: { gte: 40, lte: 100 },
          },
          include: expect.objectContaining({
            user: expect.any(Object),
          }),
          take: expect.any(Number),
        }),
      );
    });

    it("сортирует результат по убыванию similarity и ограничивает limit записями", async () => {
      (prisma.readingDna.findUnique as any).mockResolvedValue(
        mockCurrentTicket,
      );

      // 3 кандидата с разной степенью сходства
      const candidateFar = {
        ...mockCurrentTicket,
        id: 11,
        ticketNumber: "BS-1111-B",
        storyFocus: 35,
        emotionalWeight: 55,
        pace: 65,
        darkness: 65,
        scope: 25,
        complexity: 45,
      };

      const candidateClose = {
        ...mockCurrentTicket,
        id: 12,
        ticketNumber: "BS-2222-C",
        storyFocus: 62,
        emotionalWeight: 82,
        pace: 42,
        darkness: 88,
        scope: 52,
        complexity: 72,
      };

      const candidateTwin = {
        ...mockCurrentTicket,
        id: 13,
        ticketNumber: "BS-3333-D",
        // идентичные оси и вкусы
      };

      (prisma.readingDna.findMany as any).mockResolvedValue([
        candidateFar,
        candidateTwin,
        candidateClose,
      ]);

      const twins = await findTwins("BS-1000-A", 2);

      expect(twins.length).toBe(2);
      expect(twins[0]?.id).toBe(13); // candidateTwin
      expect(twins[1]?.id).toBe(12); // candidateClose
      expect(twins[0]?.similarity).toBeGreaterThanOrEqual(
        twins[1]?.similarity ?? 0,
      );
    });

    it("возвращает пустой массив, если текущий билет не найден", async () => {
      (prisma.readingDna.findUnique as any).mockResolvedValue(null);

      const twins = await findTwins("BS-UNKNOWN", 5);
      expect(twins).toEqual([]);
      expect(prisma.readingDna.findMany).not.toHaveBeenCalled();
    });
  });

  describe("incrementShareCount", () => {
    it("инкрементирует shareCount и возвращает новое значение", async () => {
      (prisma.readingDna.findFirst as any).mockResolvedValue({
        id: 10,
        ticketNumber: "BS-1000-A",
      });
      (prisma.readingDna.update as any).mockResolvedValue({ shareCount: 4 });

      const count = await incrementShareCount("BS-1000-A");

      expect(prisma.readingDna.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [{ ticketNumber: "BS-1000-A" }, { shortCode: "BS-1000-A" }],
        },
      });
      expect(prisma.readingDna.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { shareCount: { increment: 1 } },
        select: { shareCount: true },
      });
      expect(count).toBe(4);
    });

    it("возвращает null, если билет не найден", async () => {
      (prisma.readingDna.findFirst as any).mockResolvedValue(null);

      const count = await incrementShareCount("BS-NONEXISTENT");

      expect(count).toBeNull();
      expect(prisma.readingDna.update).not.toHaveBeenCalled();
    });
  });

  describe("getTicketDuels (двусторонний журнал)", () => {
    it("находит и входящие, и исходящие дуэли и определяет направление", async () => {
      const myTicket = { id: 42, ticketNumber: "BS-4242-X" };
      (prisma.readingDna.findFirst as any).mockResolvedValue(myTicket);

      (prisma.readingDnaDuel.count as any).mockResolvedValue(2);

      const incomingDuel = {
        id: 1,
        targetDnaId: 42,
        challengerDnaId: 99,
        challengerName: "Олег",
        compatibility: 88,
        verdict: "Отличное совпадение",
        breakdown: { kryptoniteConflict: false },
        createdAt: new Date("2026-11-20T10:00:00Z"),
        challengerDna: {
          ticketNumber: "BS-9999-O",
          customName: "Олег",
          archetypeName: "Искатель",
        },
        targetDna: {
          ticketNumber: "BS-4242-X",
          customName: "Я",
          archetypeName: "Философ",
        },
      };

      const outgoingDuel = {
        id: 2,
        targetDnaId: 105,
        challengerDnaId: 42,
        challengerName: null,
        compatibility: 74,
        verdict: "Хороший резонанс",
        breakdown: { kryptoniteConflict: true },
        createdAt: new Date("2026-11-21T12:00:00Z"),
        challengerDna: {
          ticketNumber: "BS-4242-X",
          customName: "Я",
          archetypeName: "Философ",
        },
        targetDna: {
          ticketNumber: "BS-1050-T",
          customName: "Татьяна",
          archetypeName: "Хранитель",
        },
      };

      (prisma.readingDnaDuel.findMany as any).mockResolvedValue([
        outgoingDuel,
        incomingDuel,
      ]);
      (prisma.readingDnaDuel.findFirst as any)
        .mockResolvedValueOnce(incomingDuel) // best
        .mockResolvedValueOnce(outgoingDuel); // worst

      const summary = await getTicketDuels("BS-4242-X", 10);

      expect(summary).not.toBeNull();
      expect(summary?.totalDuels).toBe(2);

      // Входящая дуэль
      expect(summary?.bestMatch?.direction).toBe("incoming");
      expect(summary?.bestMatch?.opponentName).toBe("Олег");
      expect(summary?.bestMatch?.opponentTicketNumber).toBe("BS-9999-O");

      // Исходящая дуэль
      expect(summary?.mainAntagonist?.direction).toBe("outgoing");
      expect(summary?.mainAntagonist?.opponentName).toBe("Татьяна");
      expect(summary?.mainAntagonist?.opponentTicketNumber).toBe("BS-1050-T");
      expect(summary?.mainAntagonist?.kryptoniteConflict).toBe(true);

      // Проверяем, что запрос в БД содержал OR по обоим полям
      expect(prisma.readingDnaDuel.count).toHaveBeenCalledWith({
        where: {
          OR: [{ targetDnaId: 42 }, { challengerDnaId: 42 }],
        },
      });
    });
  });

  describe("автообогащение книг билета из каталога", () => {
    it("getTicket подтягивает актуальные title, author и coverImageUrl для published-книг", async () => {
      (prisma.readingDna.findFirst as any).mockResolvedValue({
        id: 5,
        ticketNumber: "BS-6915-F",
        customName: "shenyao",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        archetypeDesc: "Описание",
        motto: "Девиз",
        theme: "dark",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: [{ title: "повелитель тайн Е Юань", bookId: 3033 }],
        kryptoniteBook: { title: "старое название", bookId: 1707 },
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        shareUrl: null,
        shortCode: null,
        qrCodeUrl: null,
        ticketImageUrl: null,
        viewsCount: 0,
        shareCount: 0,
        duelsCount: 0,
        retestCount: 0,
        createdAt: new Date(),
      });
      (prisma.readingDna.update as any).mockResolvedValue({});
      (prisma.book.findMany as any).mockResolvedValue([
        {
          id: 3033,
          title: "Повелитель тайн",
          author: "Е Юань",
          coverImageUrl: "https://bookstrata.ru/img/cover-3033.webp",
          status: "published",
          mergedIntoId: null,
        },
        {
          id: 1707,
          title: "Гарри Поттер",
          author: "Джоан Роулинг",
          coverImageUrl: "https://bookstrata.ru/img/cover-1707.webp",
          status: "published",
          mergedIntoId: null,
        },
      ]);

      const ticket = await getTicket("BS-6915-F");

      expect(ticket?.favoriteBooks[0]).toEqual({
        title: "Повелитель тайн",
        author: "Е Юань",
        bookId: 3033,
        coverImageUrl: "https://bookstrata.ru/img/cover-3033.webp",
      });
      expect(ticket?.kryptoniteBook).toEqual({
        title: "Гарри Поттер",
        author: "Джоан Роулинг",
        bookId: 1707,
        coverImageUrl: "https://bookstrata.ru/img/cover-1707.webp",
      });
    });

    it("getTicket переходит по mergedIntoId, если книга билета склеена с каноном", async () => {
      (prisma.readingDna.findFirst as any).mockResolvedValue({
        id: 6,
        ticketNumber: "BS-9999-M",
        customName: "user",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        archetypeDesc: "Описание",
        motto: "Девиз",
        theme: "dark",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: [{ title: "старый черновик", bookId: 500 }],
        kryptoniteBook: null,
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        shareUrl: null,
        shortCode: null,
        qrCodeUrl: null,
        ticketImageUrl: null,
        viewsCount: 0,
        shareCount: 0,
        duelsCount: 0,
        retestCount: 0,
        createdAt: new Date(),
      });
      (prisma.readingDna.update as any).mockResolvedValue({});
      (prisma.book.findMany as any)
        .mockResolvedValueOnce([
          {
            id: 500,
            title: "старый черновик",
            author: null,
            coverImageUrl: "",
            status: "draft",
            mergedIntoId: 900,
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 900,
            title: "Каноническое название",
            author: "Канонический Автор",
            coverImageUrl: "https://bookstrata.ru/img/canon-900.webp",
            status: "published",
            mergedIntoId: null,
          },
        ]);

      const ticket = await getTicket("BS-9999-M");

      expect(ticket?.favoriteBooks[0]).toEqual({
        title: "Каноническое название",
        author: "Канонический Автор",
        bookId: 900,
        coverImageUrl: "https://bookstrata.ru/img/canon-900.webp",
      });
    });

    it("getTicket дозаполняет author и coverImageUrl для draft-книги, сохраняя title", async () => {
      (prisma.readingDna.findFirst as any).mockResolvedValue({
        id: 7,
        ticketNumber: "BS-1234-D",
        customName: "user",
        archetype: "meaning-architect",
        archetypeName: "Архитектор смыслов",
        archetypeDesc: "Описание",
        motto: "Девиз",
        theme: "dark",
        storyFocus: 50,
        emotionalWeight: 50,
        pace: 50,
        darkness: 50,
        scope: 50,
        complexity: 50,
        favoriteBooks: [{ title: "Пользовательское название", bookId: 600 }],
        kryptoniteBook: null,
        likedGenres: [],
        dislikedGenres: [],
        favoriteAuthors: [],
        shareUrl: null,
        shortCode: null,
        qrCodeUrl: null,
        ticketImageUrl: null,
        viewsCount: 0,
        shareCount: 0,
        duelsCount: 0,
        retestCount: 0,
        createdAt: new Date(),
      });
      (prisma.readingDna.update as any).mockResolvedValue({});
      (prisma.book.findMany as any).mockResolvedValue([
        {
          id: 600,
          title: "Другое название в черновике",
          author: "Автор из админки",
          coverImageUrl: "https://bookstrata.ru/img/draft-600.webp",
          status: "draft",
          mergedIntoId: null,
        },
      ]);

      const ticket = await getTicket("BS-1234-D");

      expect(ticket?.favoriteBooks[0]).toEqual({
        title: "Пользовательское название",
        author: "Автор из админки",
        bookId: 600,
        coverImageUrl: "https://bookstrata.ru/img/draft-600.webp",
      });
    });

    it("saveDna обогащает книгу данными опубликованной записи по ID общего сервиса", async () => {
      resolveSharedBook.mockResolvedValueOnce({ id: 808 });
      (prisma.book.findMany as any).mockResolvedValueOnce([
        {
          id: 808,
          title: "Божественная комедия",
          author: "Данте Алигьери",
          mergedIntoId: null,
          coverImageUrl: "https://bookstrata.ru/img/dante.webp",
          status: "published",
        },
      ]);
      (prisma.readingDna.findUnique as any).mockResolvedValue(null);
      (prisma.readingDna.create as any).mockImplementation(({ data }: any) =>
        Promise.resolve({
          ...data,
          id: 8,
          ticketNumber: "BS-8080-A",
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );

      const saved = await saveDna(
        {
          ...sampleInput,
          favoriteBooks: [
            { title: "«божественная комедия»", author: "Данте Алигьери" },
          ],
          kryptoniteBook: null,
        },
        42,
      );

      expect(saved.favoriteBooks[0]).toEqual({
        title: "Божественная комедия",
        author: "Данте Алигьери",
        bookId: 808,
        coverImageUrl: "https://bookstrata.ru/img/dante.webp",
      });
    });
  });

  describe("getPublicTickets", () => {
    it("отдаёт только публичные билеты витринным минимумом, без приватных полей", async () => {
      vi.mocked(prisma.readingDna.findMany).mockResolvedValue([
        {
          ticketNumber: "BS-1111-A",
          customName: "Гость",
          archetypeName: "Архитектор смыслов",
          motto: "Читаю, чтобы понять",
          theme: "dark",
          storyFocus: 80,
          emotionalWeight: 70,
          pace: 60,
          darkness: 50,
          scope: 75,
          complexity: 90,
          ticketImageUrl: "https://example.com/ticket.webp",
          viewsCount: 12,
          // Приватные поля строки БД не должны утечь в публичную ленту
          userId: 42,
          guestToken: "secret-token",
          favoriteBooks: [{ title: "Улисс" }],
        },
      ] as any);

      const tickets = await getPublicTickets(2);

      expect(prisma.readingDna.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { isPublic: true },
          orderBy: [{ viewsCount: "desc" }, { createdAt: "desc" }],
          take: 2,
        }),
      );
      const select = vi.mocked(prisma.readingDna.findMany).mock.calls[0][0]
        ?.select as any;
      expect(select).toMatchObject({
        ticketNumber: true,
        archetypeName: true,
        motto: true,
      });
      expect(select?.guestToken).toBeUndefined();
      expect(select?.userId).toBeUndefined();
      expect(select?.favoriteBooks).toBeUndefined();

      expect(tickets).toHaveLength(1);
      expect(tickets[0]).toEqual({
        ticketNumber: "BS-1111-A",
        customName: "Гость",
        archetypeName: "Архитектор смыслов",
        motto: "Читаю, чтобы понять",
        theme: "dark",
        axes: {
          storyFocus: 80,
          emotionalWeight: 70,
          pace: 60,
          darkness: 50,
          scope: 75,
          complexity: 90,
        },
        ticketImageUrl: "https://example.com/ticket.webp",
        viewsCount: 12,
      });
    });
  });

  describe("getAdminTickets", () => {
    it("отдаёт гостевые и приватные билеты со склада, без guestToken, с фильтрами и пагинацией", async () => {
      vi.mocked(prisma.readingDna.findMany).mockResolvedValue([
        {
          ticketNumber: "BS-2222-B",
          customName: "Гость",
          archetype: "meaning-architect",
          archetypeName: "Архитектор смыслов",
          motto: "Читаю, чтобы понять",
          theme: "dark",
          storyFocus: 80,
          emotionalWeight: 70,
          pace: 60,
          darkness: 50,
          scope: 75,
          complexity: 90,
          isPublic: false,
          ticketImageUrl: null,
          viewsCount: 3,
          shareCount: 1,
          duelsCount: 2,
          createdAt: new Date("2026-01-02T00:00:00Z"),
          userId: null,
          guestToken: "secret-token",
          user: null,
        },
      ] as any);
      vi.mocked(prisma.readingDna.count).mockResolvedValue(1);

      const result = await getAdminTickets({
        q: "BS-2222",
        scope: "guest",
        visibility: "private",
        limit: 20,
        offset: 40,
      });

      expect(prisma.readingDna.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: null,
            isPublic: false,
            OR: [
              { ticketNumber: { contains: "BS-2222", mode: "insensitive" } },
              { customName: { contains: "BS-2222", mode: "insensitive" } },
              { archetypeName: { contains: "BS-2222", mode: "insensitive" } },
            ],
          },
          orderBy: { createdAt: "desc" },
          skip: 40,
          take: 20,
        }),
      );
      const select = vi.mocked(prisma.readingDna.findMany).mock.calls[0][0]
        ?.select as any;
      expect(select?.guestToken).toBeUndefined();
      expect(select?.ticketNumber).toBe(true);

      expect(result.total).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.offset).toBe(40);
      expect(result.tickets).toHaveLength(1);
      expect(result.tickets[0]).toMatchObject({
        ticketNumber: "BS-2222-B",
        isPublic: false,
        isGuest: true,
        ownerUsername: null,
        viewsCount: 3,
        shareCount: 1,
        duelsCount: 2,
      });
      expect((result.tickets[0] as any).guestToken).toBeUndefined();
    });

    it("ограничивает limit сверху 100 и offset снизу 0, для авторизованных ищет userId not null", async () => {
      vi.mocked(prisma.readingDna.findMany).mockResolvedValue([] as any);
      vi.mocked(prisma.readingDna.count).mockResolvedValue(0);

      const result = await getAdminTickets({ scope: "user", limit: 500, offset: -10 });

      expect(result.limit).toBe(100);
      expect(result.offset).toBe(0);
      expect(prisma.readingDna.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: { not: null } },
          skip: 0,
          take: 100,
        }),
      );
    });
  });
});
