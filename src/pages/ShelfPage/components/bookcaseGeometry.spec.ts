import { describe, expect, it } from "vitest";
import {
  chunkRows,
  colorFor,
  GAP,
  layoutRow,
  openReserve,
  pickBreakpoint,
  readableText,
  rowOffset,
  SPINE_PALETTE,
  thicknessFor,
  thicknessForBook,
} from "./bookcaseGeometry";

describe("pickBreakpoint", () => {
  it("выбирает только высоту по ширине контейнера (число книг в ряд не ограничивает)", () => {
    expect(pickBreakpoint(0)).toEqual({ minWidth: 0, height: 240 });
    expect(pickBreakpoint(639)).toEqual({ minWidth: 0, height: 240 });
    expect(pickBreakpoint(640)).toEqual({ minWidth: 640, height: 280 });
    expect(pickBreakpoint(1023)).toEqual({ minWidth: 640, height: 280 });
    expect(pickBreakpoint(1024)).toEqual({ minWidth: 1024, height: 300 });
  });
});

describe("chunkRows", () => {
  it("заполняет ряд по ширине целиком, без лимита числа книг", () => {
    const items = [50, 50, 50].map((thickness) => ({ thickness }));
    const rows = chunkRows(items, 110);
    expect(rows.map((row) => row.length)).toEqual([2, 1]);

    const many = Array.from({ length: 8 }, () => ({ thickness: 10 }));
    expect(chunkRows(many, 1000).map((row) => row.length)).toEqual([8]);
  });

  it("учитывает зазор GAP между книгами", () => {
    const items = [40, 40].map((thickness) => ({ thickness }));
    // 40 + GAP + 40 = 83 > 82 — вторая книга уходит на следующий ряд
    expect(chunkRows(items, 80 + GAP - 1).map((r) => r.length)).toEqual([1, 1]);
    expect(chunkRows(items, 80 + GAP).map((r) => r.length)).toEqual([2]);
  });
});

describe("запас под открытие книги", () => {
  it("openReserve: худший случай — самая тонкая книга в середине ряда", () => {
    // обложка 198 вместо корешка 26 (+172) и по +13 зазора с обеих сторон от OPEN_GAP вместо GAP
    expect(openReserve(198, 26)).toBe(198);
    expect(openReserve(185, 26)).toBe(185);
    // книга толще обложки — запас не нужен
    expect(openReserve(100, 140)).toBe(0);
  });

  it("ряд, заполненный до предела с запасом, не переполняется при открытии любой книги", () => {
    const cover = 198; // высота 300 × COVER_RATIO 0.66
    const rowWidth = 1000;
    const limit = rowWidth - openReserve(cover, 26);
    const pattern = [26, 44, 32, 38, 26, 44, 30, 36];
    const items = Array.from({ length: 60 }, (_, i) => ({
      thickness: pattern[i % pattern.length]!,
    }));
    const rows = chunkRows(items, limit);
    expect(rows.length).toBeGreaterThan(1);

    rows.forEach((row, rowIndex) => {
      const thicknesses = row.map((item) => item.thickness);
      // ряд заполнен жадно: следующая книга уже не помещается в лимит
      if (rowIndex < rows.length - 1) {
        const closedWidth =
          thicknesses.reduce((sum, t) => sum + t, 0) + GAP * (row.length - 1);
        expect(closedWidth).toBeGreaterThan(limit - 44 - GAP);
      }
      // ни одна открытая книга не выталкивает ряд за width (последняя не «улетает» вниз)
      thicknesses.forEach((_, openIndex) => {
        expect(layoutRow(thicknesses, openIndex, cover).width).toBeLessThanOrEqual(rowWidth);
      });
    });
  });
});

describe("layoutRow", () => {
  it("раскладывает закрытые книги с зазором GAP", () => {
    const layout = layoutRow([30, 30, 30], -1, 100);
    expect(layout.slots).toEqual([0, 33, 66]);
    expect(layout.width).toBe(96);
  });

  it("открытая книга занимает ширину обложки и раздвигает соседей на OPEN_GAP", () => {
    const layout = layoutRow([30, 30, 30], 1, 100);
    expect(layout.slots).toEqual([0, 46, 162]);
    expect(layout.width).toBe(192);
  });
});

describe("rowOffset", () => {
  it("выравнивает ряд по левому краю, без центрирования", () => {
    const layout = layoutRow([30, 30, 30], -1, 100);
    expect(rowOffset(layout, 200, -1, 100)).toBe(0);
    const withOpen = layoutRow([30, 30, 30], 1, 100);
    expect(rowOffset(withOpen, 400, 1, 100)).toBe(0);
  });

  it("при переполнении центрирует открытую книгу, не выходя за края", () => {
    const layout = layoutRow([40, 40, 40], 1, 200);
    // slots [0, 56, 312], width 352; центр открытой = 56+100=156
    expect(rowOffset(layout, 200, 1, 200)).toBe(-56);
    expect(rowOffset(layout, 200, 1, 200)).toBeGreaterThanOrEqual(200 - layout.width);
  });
});

describe("цвет и толщина корешка", () => {
  it("colorFor детерминирован и из палитры", () => {
    expect(colorFor("dune")).toBe(colorFor("dune"));
    expect(SPINE_PALETTE).toContain(colorFor("dune"));
    expect(colorFor("dune")).not.toBe(colorFor("1984"));
  });

  it("thicknessFor детерминирован и в диапазоне 28–52", () => {
    const t = thicknessFor("dune");
    expect(t).toBe(thicknessFor("dune"));
    expect(t).toBeGreaterThanOrEqual(28);
    expect(t).toBeLessThanOrEqual(52);
  });

  it("thicknessForBook: по pageCount толще, без pageCount — хэш, минимум 26", () => {
    expect(thicknessForBook("x", null)).toBe(thicknessFor("x"));
    expect(thicknessForBook("x", undefined)).toBe(thicknessFor("x"));
    expect(thicknessForBook("x", 1000)).toBe(44);
    expect(thicknessForBook("x", 120)).toBeGreaterThanOrEqual(26);
    expect(thicknessForBook("x", 120)).toBeLessThan(thicknessForBook("x", 560));
  });

  it("readableText подбирает тёмный текст для светлого фона", () => {
    expect(readableText("#000000")).toBe("#fafaf9");
    expect(readableText("#ffffff")).toBe("#1c1917");
    expect(readableText("не цвет")).toBe("#fafaf9");
  });
});
