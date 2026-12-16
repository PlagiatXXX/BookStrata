import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../lib/prisma.js", () => ({
  prisma: {
    readingDnaDailyState: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn() },
    readingDnaDailyAnswer: { findMany: vi.fn(), create: vi.fn() },
    readingDna: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
}));

import { prisma } from "../../lib/prisma.js";
import {
  getDailyForTicket,
  answerDailyForTicket,
  replaceDailyForTicket,
  findTicketForDaily,
  DailyConflictError,
} from "./readingDnaDaily.service.js";

const ticket = { id: 7, profileVersion: 1 };
const mocked = vi.mocked(prisma as any);

beforeEach(() => {
  vi.clearAllMocks();
  mocked.readingDnaDailyAnswer.findMany.mockResolvedValue([]);
});

describe("getDailyForTicket", () => {
  it("нет состояния — выдаёт pending-вопрос", async () => {
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce(null);
    mocked.readingDnaDailyState.upsert.mockResolvedValueOnce({});

    const result = await getDailyForTicket(ticket, "2026-12-16");

    expect(result.status).toBe("pending");
    if (result.status === "pending") {
      expect(result.question.options.length).toBeGreaterThanOrEqual(3);
      // сигналы клиенту не отдаются
      expect(result.question.options[0]).not.toHaveProperty("signals");
    }
  });

  it("pending не сгорает при смене даты", async () => {
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "pending",
      profileVersion: 1, issuedCount: 2,
    });

    const result = await getDailyForTicket(ticket, "2026-12-25");

    expect(result.status).toBe("pending");
    if (result.status === "pending") {
      expect(result.question.templateId).toBe("half-page-sentence");
    }
  });

  it("answered + та же дата — cooldown; следующая дата — новый pending", async () => {
    mocked.readingDnaDailyState.findUnique
      .mockResolvedValueOnce({
        currentTemplateId: "half-page-sentence", lastOptionIndex: 0,
        status: "answered", profileVersion: 1, issuedCount: 2,
        lastAnswerLocalDate: "2026-12-16",
      })
      .mockResolvedValueOnce({
        currentTemplateId: "half-page-sentence", lastOptionIndex: 0,
        status: "answered", profileVersion: 1, issuedCount: 2,
        lastAnswerLocalDate: "2026-12-16",
      });
    mocked.readingDnaDailyState.upsert.mockResolvedValueOnce({});

    const today = await getDailyForTicket(ticket, "2026-12-16");
    expect(today.status).toBe("cooldown");

    const tomorrow = await getDailyForTicket(ticket, "2026-12-17");
    expect(tomorrow.status).toBe("pending");
  });

  it("устаревшая profileVersion — состояние пересоздаётся", async () => {
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "pending",
      profileVersion: 1, issuedCount: 5,
    });
    mocked.readingDnaDailyState.upsert.mockResolvedValueOnce({});

    const result = await getDailyForTicket({ id: 7, profileVersion: 2 }, "2026-12-16");
    expect(result.status).toBe("pending");
    expect(mocked.readingDnaDailyState.upsert).toHaveBeenCalledOnce();
  });
});

describe("answerDailyForTicket", () => {
  it("чужой/устаревший templateId — DailyConflictError", async () => {
    mocked.$transaction.mockImplementationOnce(async (fn: any) => fn(mocked));
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "pending", profileVersion: 1,
    });

    await expect(
      answerDailyForTicket(ticket, { templateId: "draining-book", optionIndex: 0, localDate: "2026-12-16" }),
    ).rejects.toBeInstanceOf(DailyConflictError);
  });

  it("корректный ответ — cooldown с label/effectText выбранного варианта", async () => {
    mocked.$transaction.mockImplementationOnce(async (fn: any) => fn(mocked));
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "pending", profileVersion: 1,
    });
    mocked.readingDnaDailyAnswer.create.mockResolvedValueOnce({});
    mocked.readingDnaDailyState.update.mockResolvedValueOnce({});

    const result = await answerDailyForTicket(ticket, {
      templateId: "half-page-sentence", optionIndex: 1, localDate: "2026-12-16",
    });

    expect(result.status).toBe("cooldown");
    if (result.status === "cooldown") {
      expect(result.lastOption.label).toBe("Пробиваюсь через силу. Не моё");
      expect(result.lastOption.effectText).toContain("ясность");
    }
    expect(mocked.readingDnaDailyAnswer.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        dnaId: 7, profileVersion: 1, templateId: "half-page-sentence",
        selectedOptionIndex: 1, signals: { complexity: -1 }, localDate: "2026-12-16",
      }),
    });
  });
});

describe("replaceDailyForTicket", () => {
  it("pending — выдаёт другой шаблон", async () => {
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "pending",
      profileVersion: 1, issuedCount: 2,
    });
    mocked.readingDnaDailyState.upsert.mockResolvedValueOnce({});

    const result = await replaceDailyForTicket(ticket, "2026-12-16");

    expect(result.status).toBe("pending");
    if (result.status === "pending") {
      expect(result.question.templateId).not.toBe("half-page-sentence");
    }
  });

  it("нет активного pending — DailyConflictError", async () => {
    mocked.readingDnaDailyState.findUnique.mockResolvedValueOnce({
      currentTemplateId: "half-page-sentence", status: "answered",
      profileVersion: 1, issuedCount: 2,
    });

    await expect(replaceDailyForTicket(ticket, "2026-12-16"))
      .rejects.toBeInstanceOf(DailyConflictError);
  });
});

describe("findTicketForDaily", () => {
  it("по userId приоритетнее гостевого токена", async () => {
    mocked.readingDna.findFirst.mockResolvedValueOnce({ id: 7, profileVersion: 3 });

    const result = await findTicketForDaily(42, "guest-token");

    expect(result).toEqual({ id: 7, profileVersion: 3 });
    expect(mocked.readingDna.findFirst).toHaveBeenCalledWith({
      where: { userId: 42 }, select: { id: true, profileVersion: true },
    });
  });

  it("без userId — по guestToken; без обоих — null", async () => {
    mocked.readingDna.findFirst.mockResolvedValueOnce({ id: 9, profileVersion: 1 });

    await expect(findTicketForDaily(null, "guest-token"))
      .resolves.toEqual({ id: 9, profileVersion: 1 });
    await expect(findTicketForDaily(null, null)).resolves.toBeNull();
  });
});
