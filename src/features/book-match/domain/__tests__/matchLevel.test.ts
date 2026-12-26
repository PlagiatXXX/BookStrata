// src/features/book-match/domain/__tests__/matchLevel.test.ts
import { describe, it, expect } from "vitest";
import { matchLevel } from "../matchLevel";

describe("matchLevel", () => {
  it("90–100: ПОПАЛО В ТОЧКУ (emerald)", () => {
    expect(matchLevel(100).label).toBe("ПОПАЛО В ТОЧКУ");
    expect(matchLevel(100).color).toBe("emerald");
    expect(matchLevel(90).label).toBe("ПОПАЛО В ТОЧКУ");
  });

  it("75–89: ПОХОЖЕ, ЭТО ТВОЁ (emerald)", () => {
    expect(matchLevel(89).label).toBe("ПОХОЖЕ, ЭТО ТВОЁ");
    expect(matchLevel(89).color).toBe("emerald");
    expect(matchLevel(75).label).toBe("ПОХОЖЕ, ЭТО ТВОЁ");
  });

  it("55–74: МОЖЕТ СРАБОТАТЬ (amber)", () => {
    expect(matchLevel(74).label).toBe("МОЖЕТ СРАБОТАТЬ");
    expect(matchLevel(74).color).toBe("amber");
    expect(matchLevel(55).label).toBe("МОЖЕТ СРАБОТАТЬ");
  });

  it("35–54: СОМНИТЕЛЬНО (amber)", () => {
    expect(matchLevel(54).label).toBe("СОМНИТЕЛЬНО");
    expect(matchLevel(54).color).toBe("amber");
    expect(matchLevel(35).label).toBe("СОМНИТЕЛЬНО");
  });

  it("0–34: НЕ СЕЙЧАС (rose)", () => {
    expect(matchLevel(34).label).toBe("НЕ СЕЙЧАС");
    expect(matchLevel(34).color).toBe("rose");
    expect(matchLevel(0).label).toBe("НЕ СЕЙЧАС");
    expect(matchLevel(0).color).toBe("rose");
  });

  it("границы между уровнями", () => {
    expect(matchLevel(89).label).toBe("ПОХОЖЕ, ЭТО ТВОЁ");
    expect(matchLevel(90).label).toBe("ПОПАЛО В ТОЧКУ");
    expect(matchLevel(74).label).toBe("МОЖЕТ СРАБОТАТЬ");
    expect(matchLevel(75).label).toBe("ПОХОЖЕ, ЭТО ТВОЁ");
    expect(matchLevel(54).label).toBe("СОМНИТЕЛЬНО");
    expect(matchLevel(55).label).toBe("МОЖЕТ СРАБОТАТЬ");
    expect(matchLevel(34).label).toBe("НЕ СЕЙЧАС");
    expect(matchLevel(35).label).toBe("СОМНИТЕЛЬНО");
  });

  it("вариант bookPage: спокойные подписи на «вы», пороги те же", () => {
    expect(matchLevel(95, "bookPage").label).toBe("Идеально вам подходит");
    expect(matchLevel(80, "bookPage").label).toBe("Скорее всего, вам понравится");
    expect(matchLevel(60, "bookPage").label).toBe("Может вас заинтересовать");
    expect(matchLevel(40, "bookPage").label).toBe("Возможно, не ваш формат");
    expect(matchLevel(10, "bookPage").label).toBe("Лучше отложить на потом");
    // цвет и диапазон не зависят от варианта
    expect(matchLevel(80, "bookPage").color).toBe(matchLevel(80).color);
    expect(matchLevel(80, "bookPage").range).toBe(matchLevel(80).range);
  });

  it("вариант по умолчанию остаётся громким (ДНК-страницы)", () => {
    expect(matchLevel(95).label).toBe("ПОПАЛО В ТОЧКУ");
    expect(matchLevel(10).label).toBe("НЕ СЕЙЧАС");
  });

  it("нижний диапазон: индикатор нейтральный, бейдж на карточках остаётся красным (§5)", () => {
    const low = matchLevel(10, "bookPage");
    expect(low.color).toBe("neutral");
    expect(low.badgeColor).toBe("rose");

    // На ДНК-страницах цвет прежний — красный
    expect(matchLevel(10).color).toBe("rose");

    // Остальные диапазоны совпадают в обоих вариантах
    expect(matchLevel(95, "bookPage").color).toBe("emerald");
    expect(matchLevel(60, "bookPage").color).toBe("amber");
    expect(matchLevel(40, "bookPage").color).toBe("amber");
  });

  it("бейджи верхних диапазонов совпадают с цветом индикатора", () => {
    expect(matchLevel(95, "bookPage").badgeColor).toBe("emerald");
    expect(matchLevel(80, "bookPage").badgeColor).toBe("emerald");
    expect(matchLevel(60, "bookPage").badgeColor).toBe("amber");
    expect(matchLevel(40, "bookPage").badgeColor).toBe("amber");
  });
});
