import { describe, it, expect, vi } from "vitest";
import { scanCandidates } from "./candidateScan";

const row = (id: number) => ({ id });

describe("scanCandidates (§7–§8, замечания №19 и №22)", () => {
  it("завершает обход без курсора, если запрос нулевого размера вернул пустую страницу", async () => {
    const result = await scanCandidates(async () => [], { chunk: 0 });

    expect(result).toEqual({ rows: [], truncated: false });
  });

  it("читает все страницы, а не первые N записей", async () => {
    const load = vi.fn(async ({ cursor }: { cursor?: { id: number } }) => {
      const start = cursor ? cursor.id : 0;
      return Array.from(
        { length: Math.min(50, 130 - start) },
        (_, index) => row(start + index + 1),
      );
    });

    const { rows, truncated } = await scanCandidates(load, { chunk: 50 });

    expect(rows).toHaveLength(130);
    expect(rows.at(-1)?.id).toBe(130);
    expect(truncated).toBe(false);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("передаёт курсор и skip=1, чтобы не читать строку дважды", async () => {
    const load = vi.fn(async ({ take }: { take: number }) =>
      Array.from({ length: take }, (_, index) => row(index + 1)),
    );

    await scanCandidates(load, { chunk: 2 });

    expect(load.mock.calls[0][0]).toEqual({ take: 2, orderBy: { id: "asc" } });
    expect(load.mock.calls[1][0]).toEqual({
      take: 2,
      skip: 1,
      cursor: { id: 2 },
      orderBy: { id: "asc" },
    });
  });

  it("останавливается на потолке и помечает усечение", async () => {
    const load = vi.fn(async ({ cursor }: { cursor?: { id: number } }) =>
      Array.from({ length: 10 }, (_, index) =>
        row((cursor?.id ?? 0) + index + 1),
      ),
    );

    const { rows, truncated } = await scanCandidates(load, {
      chunk: 10,
      max: 30,
    });

    expect(rows).toHaveLength(30);
    expect(truncated).toBe(true);
  });
});
