import { describe, expect, it } from "vitest";
import {
  chunkRows,
  colorFor,
  GAP,
  layoutRow,
  moveBook,
  pickBreakpoint,
  readableText,
  reflowRows,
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

  it("начинает новый ряд с книги, помеченной rowStart, даже если место осталось", () => {
    const items = [
      { thickness: 10 },
      { thickness: 10 },
      { thickness: 10, rowStart: true },
      { thickness: 10 },
    ];
    expect(chunkRows(items, 1000).map((r) => r.length)).toEqual([2, 2]);
    // Первая книга с rowStart не создаёт пустой ряд
    expect(
      chunkRows([{ thickness: 10, rowStart: true }, { thickness: 10 }], 1000).map(
        (r) => r.length,
      ),
    ).toEqual([2]);
  });

  it("учитывает зазор GAP между книгами", () => {
    const items = [40, 40].map((thickness) => ({ thickness }));
    // 40 + GAP + 40 = 83 > 82 — вторая книга уходит на следующий ряд
    expect(chunkRows(items, 80 + GAP - 1).map((r) => r.length)).toEqual([1, 1]);
    expect(chunkRows(items, 80 + GAP).map((r) => r.length)).toEqual([2]);
  });
});

describe("reflowRows", () => {
  const b = (id: string, thickness = 50) => ({ id, thickness });

  it("вытесняет хвост переполненного ряда в начало следующего, сохраняя неполные ряды", () => {
    const rows = [[b("a"), b("b"), b("c")], [b("d")]];
    // maxWidth 110: в ряд влезают 2 книги (50+3+50=103), третья уходит к d
    const out = reflowRows(rows, 110, (x) => x.thickness);
    expect(out.map((r) => r.map((x) => x.id))).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("каскадно вытесняет вниз до нового ряда в конце", () => {
    const rows = [[b("a", 60), b("b", 60)], [b("c", 60), b("d", 60)]];
    const out = reflowRows(rows, 70, (x) => x.thickness);
    expect(out.map((r) => r.map((x) => x.id))).toEqual([
      ["a"],
      ["b"],
      ["c"],
      ["d"],
    ]);
  });

  it("сохраняет неполный ряд, если он не переполнен", () => {
    const rows = [[b("a")], [b("b"), b("c")]];
    const out = reflowRows(rows, 110, (x) => x.thickness);
    expect(out.map((r) => r.map((x) => x.id))).toEqual([
      ["a"],
      ["b", "c"],
    ]);
  });

  it("не теряет и не дублирует книги, порядок в плоском списке сохраняется", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    const rows = [[b("a", 40), b("b", 40)], [b("c", 40), b("d", 40)], [b("e", 40), b("f", 40), b("g", 40)]];
    const out = reflowRows(rows, 100, (x) => x.thickness);
    expect(out.flat().map((x) => x.id)).toEqual(ids);
    expect(out.every((r) => r.length > 0)).toBe(true);
  });
});

describe("moveBook", () => {
  const books = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  it("переставляет активную книгу на позицию целевой, исходный массив не мутирует", () => {
    expect(moveBook(books, "a", "c").map((b) => b.id)).toEqual(["b", "c", "a", "d"]);
    expect(moveBook(books, "d", "a").map((b) => b.id)).toEqual(["d", "a", "b", "c"]);
    expect(books.map((b) => b.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("с after=true ставит книгу ПОСЛЕ целевой (drop справа от её центра)", () => {
    expect(moveBook(books, "d", "a", true).map((b) => b.id)).toEqual(["a", "d", "b", "c"]);
    expect(moveBook(books, "a", "c", true).map((b) => b.id)).toEqual(["b", "c", "a", "d"]);
    expect(moveBook(books, "a", "d", true).map((b) => b.id)).toEqual(["b", "c", "d", "a"]);
  });

  it("возвращает копию без изменений при равных или неизвестных id", () => {
    expect(moveBook(books, "b", "b")).toEqual(books);
    expect(moveBook(books, "b", "missing")).toEqual(books);
    expect(moveBook(books, "missing", "a")).toEqual(books);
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
