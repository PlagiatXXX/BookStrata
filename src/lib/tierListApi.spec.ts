import { describe, it, expect, vi } from "vitest";
import {
  transformApiToState,
  isSeasonalTheme,
  resolveDisplayTheme,
  SEASONAL_THEMES,
  THEME_LABELS,
  THEME_COLORS,
  normalizeTheme,
  createTierList,
  getFavoritesPreview,
  collectFavorites,
} from "./tierListApi";
import { apiClient, ApiRequestError } from "./api-client";
import type { ApiTierListResponse } from "@/types/api";

const baseResponse: ApiTierListResponse = {
  id: "list-1",
  slug: "my-list",
  title: "Мой список",
  year: null,
  isPublic: true,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  user: { id: 1, username: "user" },
  tiers: [
    {
      id: 1,
      title: "S",
      color: "#ff8000",
      rank: 0,
      items: [
        {
          rank: 0,
          book: {
            id: 10,
            title: "Анна Каренина",
            author: "Лев Толстой",
            coverImageUrl: "/cover.jpg",
            description: "Роман",
            thoughts: null,
            createdAt: "2026-01-01T00:00:00Z",
            slug: "anna-karenina",
            status: "published",
          },
        },
      ],
    },
  ],
  unrankedBooks: [],
};

describe("transformApiToState — проброс каталога (Фаза 5.3)", () => {
  it("сохраняет slug и status книги для ссылок на /books/{slug}", () => {
    const state = transformApiToState(baseResponse);

    expect(state.books["10"]).toMatchObject({
      slug: "anna-karenina",
      status: "published",
    });
  });

  it("пробрасывает authorSlug книги для ссылки на /authors/{slug}", () => {
    const response: ApiTierListResponse = {
      ...baseResponse,
      tiers: [
        {
          ...baseResponse.tiers![0],
          items: [
            {
              rank: 0,
              book: {
                ...baseResponse.tiers![0].items![0].book,
                authorSlug: "lev-tolstoy",
              },
            },
          ],
        },
      ],
    };

    const state = transformApiToState(response);

    expect(state.books["10"].authorSlug).toBe("lev-tolstoy");
  });

  it("не ломается, если slug/status отсутствуют (старые данные)", () => {
    const response: ApiTierListResponse = {
      ...baseResponse,
      tiers: [
        {
          ...baseResponse.tiers![0],
          items: [
            {
              rank: 0,
              book: {
                id: 11,
                title: "Старая книга",
                author: "Автор",
                coverImageUrl: "",
                description: null,
                thoughts: null,
                createdAt: "2026-01-01T00:00:00Z",
              },
            },
          ],
        },
      ],
    };

    const state = transformApiToState(response);

    expect(state.books["11"].slug).toBeUndefined();
    expect(state.books["11"].status).toBeUndefined();
    expect(state.books["11"].authorSlug).toBeUndefined();
  });
});

describe("tierListApi seasonal themes", () => {
  it("correctly identifies seasonal themes", () => {
    expect(isSeasonalTheme("autumn-leaves")).toBe(true);
    expect(isSeasonalTheme("autumn-rain")).toBe(true);
    expect(isSeasonalTheme("winter-frost")).toBe(true);
    expect(isSeasonalTheme("winter-aurora")).toBe(true);
    expect(isSeasonalTheme("winter-newyear")).toBe(true);
    expect(isSeasonalTheme("default")).toBe(false);
    expect(isSeasonalTheme("pixel")).toBe(false);
    expect(isSeasonalTheme(null)).toBe(false);
    expect(isSeasonalTheme(undefined)).toBe(false);
  });

  it("resolveDisplayTheme возвращает сезонные темы как есть — без подмены для не-админов", () => {
    // Новогодняя («winter-newyear») и осенняя («autumn-leaves») открыты всем:
    // resolveDisplayTheme больше не подменяет их на открытые аналоги.
    expect(resolveDisplayTheme("autumn-leaves")).toBe("autumn-leaves");
    expect(resolveDisplayTheme("winter-newyear")).toBe("winter-newyear");
    expect(resolveDisplayTheme("autumn-rain")).toBe("autumn-rain");
    expect(resolveDisplayTheme("winter-frost")).toBe("winter-frost");
  });

  it("contains labels and colors for all seasonal themes", () => {
    for (const theme of SEASONAL_THEMES) {
      expect(THEME_LABELS[theme]).toBeDefined();
      expect(THEME_COLORS[theme]).toBeDefined();
      expect(THEME_COLORS[theme].bg).toMatch(/^#/);
      expect(normalizeTheme(theme)).toBe(theme);
    }
  });

  it("omits theme from apiClient.post payload when not provided", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ id: "new-id" } as any);
    await createTierList("Заголовок", "Описание");
    expect(postSpy).toHaveBeenCalledWith("/tier-lists", {
      title: "Заголовок",
      description: "Описание",
    });
    postSpy.mockRestore();
  });

  it("passes theme to apiClient.post when provided in createTierList", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ id: "new-id" } as any);
    await createTierList("Заголовок", "Описание", "autumn-leaves");
    expect(postSpy).toHaveBeenCalledWith("/tier-lists", {
      title: "Заголовок",
      description: "Описание",
      theme: "autumn-leaves",
    });
    postSpy.mockRestore();
  });
});

describe("tierListApi — подборка «Мои любимые книги»", () => {
  const preview = {
    totalBooks: 12,
    totalLists: 3,
    covers: ["/a.jpg", "/b.jpg"],
    years: [2024, 2025],
    existingListId: "fav-1",
  };

  it("getFavoritesPreview пробрасывает year и возвращает данные как есть", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue(preview as any);
    const result = await getFavoritesPreview(2025);
    expect(getSpy).toHaveBeenCalledWith("/tier-lists/favorites/preview", { year: 2025 });
    expect(result).toEqual(preview);
    getSpy.mockRestore();
  });

  it("getFavoritesPreview без year не передаёт параметр", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue(preview as any);
    await getFavoritesPreview();
    expect(getSpy).toHaveBeenCalledWith("/tier-lists/favorites/preview", {});
    getSpy.mockRestore();
  });

  it("collectFavorites шлёт year в теле и возвращает результат", async () => {
    const collected = { id: "fav-1", slug: "moi-lyubimye-knigi", created: true, booksCount: 12 };
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue(collected as any);
    const result = await collectFavorites(2025);
    expect(postSpy).toHaveBeenCalledWith("/tier-lists/favorites/collect", { year: 2025 });
    expect(result).toEqual(collected);
    postSpy.mockRestore();
  });

  it("collectFavorites без year шлёт пустое тело", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValue({ id: "fav-1" } as any);
    await collectFavorites();
    expect(postSpy).toHaveBeenCalledWith("/tier-lists/favorites/collect", {});
    postSpy.mockRestore();
  });

  it("collectFavorites пробрасывает ошибку с кодом favorites_empty (409)", async () => {
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockRejectedValue(new ApiRequestError("favorites_empty", "Нет книг для подборки", 409));
    await expect(collectFavorites()).rejects.toMatchObject({ code: "favorites_empty", status: 409 });
    postSpy.mockRestore();
  });
});

