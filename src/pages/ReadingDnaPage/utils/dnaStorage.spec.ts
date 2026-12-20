import { describe, it, expect, beforeEach } from "vitest";
import {
  getDnaTicketStorageKey,
  getDnaDraftStorageKey,
  cleanupLegacyDnaStorage,
  LEGACY_DNA_TICKET_KEY,
  LEGACY_DNA_DRAFT_KEY,
  normalizeDnaAxes,
  parseDnaTicket,
  normalizeDnaBooks,
  normalizeDnaTouchedAxes,
  encodeDnaStorage,
  decodeDnaStorage,
} from "./dnaStorage";

describe("dnaStorage utils", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("getDnaTicketStorageKey", () => {
    it("возвращает ключ для гостя, если userId не передан", () => {
      expect(getDnaTicketStorageKey()).toBe("bs_reading_dna_ticket_guest");
      expect(getDnaTicketStorageKey(null)).toBe("bs_reading_dna_ticket_guest");
      expect(getDnaTicketStorageKey(undefined)).toBe("bs_reading_dna_ticket_guest");
    });

    it("возвращает изолированный ключ для конкретного пользователя", () => {
      expect(getDnaTicketStorageKey(42)).toBe("bs_reading_dna_ticket_user_42");
      expect(getDnaTicketStorageKey(101)).toBe("bs_reading_dna_ticket_user_101");
    });
  });

  describe("getDnaDraftStorageKey", () => {
    it("возвращает ключ черновика для гостя, если userId не передан", () => {
      expect(getDnaDraftStorageKey()).toBe("bs_reading_dna_draft_guest");
      expect(getDnaDraftStorageKey(null)).toBe("bs_reading_dna_draft_guest");
    });

    it("возвращает изолированный ключ черновика для пользователя", () => {
      expect(getDnaDraftStorageKey(42)).toBe("bs_reading_dna_draft_user_42");
    });
  });

  describe("версионирование локальных данных", () => {
    it("читает текущую оболочку и прежние записи без версии, но игнорирует неизвестную версию", () => {
      expect(decodeDnaStorage(encodeDnaStorage({ step: 2 }))).toEqual({ step: 2 });
      expect(decodeDnaStorage({ step: 1 })).toEqual({ step: 1 });
      expect(decodeDnaStorage({ __dnaStorageVersion: 99, data: { step: 3 } })).toBeNull();
    });
  });

  describe("проверка локальных данных", () => {
    it("filters malformed draft books and touched-axis values", () => {
      expect(normalizeDnaBooks([{ title: "Книга" }, { title: 3 }, null])).toEqual([
        { title: "Книга" }, null, null,
      ]);
      expect(normalizeDnaTouchedAxes({ pace: true, storyFocus: "yes", invalid: true }))
        .toEqual({ pace: true });
    });

    it("normalizes malformed, non-finite, and out-of-range axes", () => {
      expect(normalizeDnaAxes({ storyFocus: 72, pace: -4, darkness: Infinity, extra: 100 }))
        .toEqual({ storyFocus: 72, emotionalWeight: 0, pace: 0, darkness: 0, scope: 0, complexity: 0 });
    });

    it("rejects incomplete tickets and malformed book entries", () => {
      expect(parseDnaTicket({ id: 1, ticketNumber: "BS-1" })).toBeNull();
      expect(parseDnaTicket({
        id: 1,
        ticketNumber: "BS-1",
        archetype: "reader",
        archetypeName: "Читатель",
        axes: {},
        favoriteBooks: [{ title: 123 }],
      })).toBeNull();
    });

    it("normalizes valid legacy tickets and fills omitted optional fields", () => {
      const ticket = parseDnaTicket({
        id: 1,
        ticketNumber: "BS-1",
        archetype: "reader",
        archetypeName: "Читатель",
        axes: { pace: 150 },
        favoriteBooks: [{ title: "Книга" }],
      });
      expect(ticket?.axes.pace).toBe(0);
      expect(ticket?.favoriteAuthors).toEqual([]);
      expect(ticket?.viewsCount).toBe(0);
    });
  });

  describe("cleanupLegacyDnaStorage", () => {
    it("удаляет устаревшие неизолированные ключи из localStorage", () => {
      localStorage.setItem(LEGACY_DNA_TICKET_KEY, JSON.stringify({ ticketNumber: "BS-OLD" }));
      localStorage.setItem(LEGACY_DNA_DRAFT_KEY, JSON.stringify({ step: 1 }));
      localStorage.setItem("other_unrelated_key", "keep-me");

      cleanupLegacyDnaStorage();

      expect(localStorage.getItem(LEGACY_DNA_TICKET_KEY)).toBeNull();
      expect(localStorage.getItem(LEGACY_DNA_DRAFT_KEY)).toBeNull();
      expect(localStorage.getItem("other_unrelated_key")).toBe("keep-me");
    });
  });
});
