import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => mockNavigate };
});

const favoritesApi = vi.hoisted(() => ({
  getFavoritesPreview: vi.fn(),
  collectFavorites: vi.fn(),
}));

vi.mock("@/lib/tierListApi", () => ({
  getFavoritesPreview: favoritesApi.getFavoritesPreview,
  collectFavorites: favoritesApi.collectFavorites,
}));

const analytics = vi.hoisted(() => ({ apiTrackEvent: vi.fn() }));
vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: analytics.apiTrackEvent }));

import { FavoritesCard } from "./FavoritesCard";
import type { FavoritesPreview } from "@/lib/tierListApi";

const PREVIEW_ALL: FavoritesPreview = {
  totalBooks: 12,
  totalLists: 3,
  covers: ["/c1.jpg", "/c2.jpg", "/c3.jpg"],
  years: [2024, 2025],
  existingListId: null,
};

function renderUi(
  props: {
    isGuest?: boolean;
    onCreateClick?: () => void;
    variant?: "card" | "tile";
  } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi
    .spyOn(client, "invalidateQueries")
    .mockImplementation((filters) => QueryClient.prototype.invalidateQueries.call(client, filters));
  const onCreateClick = props.onCreateClick ?? vi.fn();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FavoritesCard
          isGuest={props.isGuest ?? false}
          onCreateClick={onCreateClick}
          variant={props.variant}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client, onCreateClick, invalidateSpy };
}

describe("FavoritesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    favoritesApi.getFavoritesPreview.mockResolvedValue(PREVIEW_ALL);
    favoritesApi.collectFavorites.mockResolvedValue({
      id: "fav-1",
      slug: "moi-lyubimye-knigi",
      created: true,
      booksCount: 12,
    });
  });

  it("гостю ничего не рендерит и не запрашивает preview", () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <FavoritesCard isGuest onCreateClick={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(container.firstChild).toBeNull();
    expect(favoritesApi.getFavoritesPreview).not.toHaveBeenCalled();
  });

  it("показывает skeleton во время загрузки", () => {
    favoritesApi.getFavoritesPreview.mockReturnValue(new Promise(() => {}));
    renderUi();
    expect(screen.getByTestId("favorites-card-skeleton")).toBeInTheDocument();
  });

  it("пустой стейт: заголовок, подсказка и кнопка создания листа", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      totalBooks: 0,
      totalLists: 0,
      covers: [],
      years: [],
      existingListId: null,
    } satisfies FavoritesPreview);
    const { onCreateClick } = renderUi();

    expect(
      await screen.findByText("Положите книгу в верхний тир любого листа — она появится здесь"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Мои любимые книги из всех тир-листов" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Создать тир-лист" }));
    expect(onCreateClick).toHaveBeenCalledTimes(1);
  });

  it("мозаика обложек, счётчик и чипсы годов (Все годы первой, годы DESC)", async () => {
    renderUi();

    expect(await screen.findByText(/12 книг из 3 ваших тир-листа/)).toBeInTheDocument();
    const imgs = Array.from(document.querySelectorAll("img"));
    expect(imgs).toHaveLength(3);
    expect(imgs.map((img) => img.getAttribute("src"))).toEqual(["/c1.jpg", "/c2.jpg", "/c3.jpg"]);
    expect((imgs[0] as HTMLImageElement).loading).toBe("lazy");

    const chips = screen.getAllByRole("button", { name: /^(Все годы|2025|2024)$/ });
    expect(chips.map((chip) => chip.textContent)).toEqual(["Все годы", "2025", "2024"]);
    expect(screen.getByRole("button", { name: "Все годы" })).toHaveAttribute("aria-pressed", "true");
  });

  it("чип года переключает запрос превью и сборку подборки", async () => {
    favoritesApi.getFavoritesPreview.mockImplementation(async (year?: number) =>
      year === 2024
        ? { totalBooks: 4, totalLists: 1, covers: ["/y2024.jpg"], years: [2025, 2024], existingListId: null }
        : PREVIEW_ALL,
    );
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "2024" }));

    expect(await screen.findByText(/4 книги из 1 вашего тир-листа/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Мои любимые книги за 2024" }),
    ).toBeInTheDocument();
    expect(favoritesApi.getFavoritesPreview).toHaveBeenCalledWith(2024);
    expect(screen.getByRole("button", { name: "2024" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    await waitFor(() => expect(favoritesApi.collectFavorites).toHaveBeenCalledWith(2024));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/fav-1", { state: { justCreated: true } }));
    expect(analytics.apiTrackEvent).toHaveBeenCalledWith("favorites_collected", {
      year: 2024,
      updated: false,
    });
  });

  it("без существующей подборки — одна кнопка сбора, переход в редактор и аналитика", async () => {
    const { invalidateSpy } = renderUi();
    await screen.findByText(/12 книг/);

    expect(screen.queryByRole("button", { name: "Открыть подборку" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Обновить" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));

    await waitFor(() => expect(favoritesApi.collectFavorites).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/fav-1", { state: { justCreated: true } }));
    expect(analytics.apiTrackEvent).toHaveBeenCalledWith("favorites_collected", {
      year: "all",
      updated: false,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["favoritesPreview"] });
  });

  it("при existingListId: главная «Создать подборку» (emerald) — подтверждение кнопками «Да»/«Отмена»; «Открыть подборку» вторичная (slate)", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      ...PREVIEW_ALL,
      existingListId: "fav-existing",
    });
    favoritesApi.collectFavorites.mockResolvedValue({
      id: "fav-existing",
      slug: "moi-lyubimye-knigi",
      created: false,
      booksCount: 12,
    });
    renderUi();
    await screen.findByText(/12 книг/);

    expect(screen.getByRole("button", { name: "Создать подборку" })).toHaveClass("bg-emerald-500");
    expect(screen.getByRole("button", { name: "Открыть подборку" })).toHaveClass("bg-slate-800");
    expect(screen.queryByRole("button", { name: "Обновить" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Открыть подборку" }));
    expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/fav-existing");

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    expect(await screen.findByText("Заменит текущую раскладку. Продолжить?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Создать подборку" })).toBeNull();
    expect(screen.getByRole("button", { name: "Да" })).toHaveClass("bg-emerald-500");
    expect(screen.getByRole("button", { name: "Отмена" })).toBeInTheDocument();
    expect(favoritesApi.collectFavorites).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Да" }));
    await waitFor(() => expect(favoritesApi.collectFavorites).toHaveBeenCalledWith(undefined));
    await waitFor(() =>
      expect(analytics.apiTrackEvent).toHaveBeenCalledWith("favorites_collected", {
        year: "all",
        updated: true,
      }),
    );
  });

  it("существующая подборка: «Отмена» снимает подтверждение, следующий клик снова взводит его", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      ...PREVIEW_ALL,
      existingListId: "fav-existing",
    });
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    expect(await screen.findByText("Заменит текущую раскладку. Продолжить?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    await waitFor(() =>
      expect(screen.queryByText("Заменит текущую раскладку. Продолжить?")).toBeNull(),
    );
    expect(screen.getByRole("button", { name: "Создать подборку" })).toBeInTheDocument();
    expect(favoritesApi.collectFavorites).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    expect(await screen.findByText("Заменит текущую раскладку. Продолжить?")).toBeInTheDocument();
    expect(favoritesApi.collectFavorites).not.toHaveBeenCalled();
  });

  it("ошибка загрузки preview показывает «Повторить», клик перезапрашивает данные", async () => {
    favoritesApi.getFavoritesPreview
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue(PREVIEW_ALL);
    renderUi();

    expect(
      await screen.findByText("Не удалось загрузить подборку любимых книг."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText(/12 книг из 3 ваших тир-листа/)).toBeInTheDocument();
    expect(favoritesApi.getFavoritesPreview).toHaveBeenCalledTimes(2);
  });

  it("ошибка collect с кодом ≠ favorites_empty — общее сообщение, без перехода и аналитики; смена года сбрасывает ошибку", async () => {
    const err = new Error("boom") as Error & { code: string };
    err.code = "internal_error";
    favoritesApi.collectFavorites.mockRejectedValue(err);
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));

    expect(await screen.findByText("Не удалось собрать подборку. Попробуйте ещё раз.")).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(analytics.apiTrackEvent).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "2025" }));
    await waitFor(() =>
      expect(screen.queryByText("Не удалось собрать подборку. Попробуйте ещё раз.")).toBeNull(),
    );
  });

  it("пустой preview с годами: чипсы видны, «Все годы» перезапрашивает без фильтра", async () => {
    favoritesApi.getFavoritesPreview.mockImplementation(async (year?: number) =>
      year === 2025
        ? { totalBooks: 2, totalLists: 1, covers: ["/c.jpg"], years: [2025], existingListId: null }
        : { totalBooks: 0, totalLists: 0, covers: [], years: [2025], existingListId: null },
    );
    renderUi();

    expect(
      await screen.findByText("Положите книгу в верхний тир любого листа — она появится здесь"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2025" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "2025" }));
    expect(await screen.findByText(/2 книги из 1 вашего тир-листа/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Все годы" }));
    expect(
      await screen.findByText("Положите книгу в верхний тир любого листа — она появится здесь"),
    ).toBeInTheDocument();
    expect(favoritesApi.getFavoritesPreview).toHaveBeenLastCalledWith(undefined);
  });

  it("ошибка favorites_empty при сборе ловится по code, без перехода", async () => {
    const err = new Error("Нет книг для подборки") as Error & { code: string };
    err.code = "favorites_empty";
    favoritesApi.collectFavorites.mockRejectedValue(err);
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));

    expect(await screen.findByText(/Нечего собирать/)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(analytics.apiTrackEvent).not.toHaveBeenCalled();
  });

  it("пустой стейт с существующей подборкой: вторичная кнопка «Открыть подборку» ведёт в лист", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      totalBooks: 0,
      totalLists: 0,
      covers: [],
      years: [],
      existingListId: "fav-existing",
    } satisfies FavoritesPreview);
    renderUi();

    expect(
      await screen.findByText("Положите книгу в верхний тир любого листа — она появится здесь"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Создать тир-лист" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Открыть подборку" }));
    expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/fav-existing");
  });

  it("ошибка preview: чипсы годов рендерятся, «Все годы» откатывает фильтр и перезапрашивает", async () => {
    favoritesApi.getFavoritesPreview.mockImplementation(async (year?: number) => {
      if (year === 2025) throw new Error("network");
      return PREVIEW_ALL;
    });
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "2025" }));

    expect(
      await screen.findByText("Не удалось загрузить подборку любимых книг."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Все годы" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2024" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Все годы" }));

    expect(await screen.findByText(/12 книг из 3 ваших тир-листа/)).toBeInTheDocument();
    expect(favoritesApi.getFavoritesPreview).toHaveBeenLastCalledWith(undefined);
  });

  it("во время collect кнопки «Создать подборку», «Открыть подборку» и чипсы годов disabled", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      ...PREVIEW_ALL,
      existingListId: "fav-existing",
    });
    favoritesApi.collectFavorites.mockReturnValue(new Promise(() => {}));
    renderUi();
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    fireEvent.click(screen.getByRole("button", { name: "Да" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Создать подборку" })).toBeDisabled(),
    );
    expect(screen.getByRole("button", { name: "Открыть подборку" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "2025" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Все годы" })).toBeDisabled();
  });
});

describe("FavoritesCard (variant=tile)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    favoritesApi.getFavoritesPreview.mockResolvedValue(PREVIEW_ALL);
    favoritesApi.collectFavorites.mockResolvedValue({
      id: "fav-1",
      slug: "moi-lyubimye-knigi",
      created: true,
      booksCount: 12,
    });
  });

  it("гостю ничего не рендерит и не запрашивает preview", () => {
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <FavoritesCard variant="tile" isGuest onCreateClick={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(container.firstChild).toBeNull();
    expect(favoritesApi.getFavoritesPreview).not.toHaveBeenCalled();
  });

  it("рендер: заголовок без года, счётчик, мозаика; чипсов годов нет, запрос всегда без года", async () => {
    renderUi({ variant: "tile" });

    expect(
      await screen.findByRole("heading", { name: "Мои любимые книги из всех тир-листов" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/12 книг из 3 ваших тир-листа/)).toBeInTheDocument();
    expect(Array.from(document.querySelectorAll("img"))).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Все годы" })).toBeNull();
    expect(screen.queryByRole("button", { name: "2025" })).toBeNull();
    expect(favoritesApi.getFavoritesPreview).toHaveBeenCalledWith(undefined);
  });

  it("«Создать подборку» собирает без года и ведёт в редактор", async () => {
    renderUi({ variant: "tile" });
    await screen.findByText(/12 книг/);

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));

    await waitFor(() => expect(favoritesApi.collectFavorites).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/tier-lists/fav-1", { state: { justCreated: true } }));
  });

  it("при существующей подборке — подтверждение «Да»/«Отмена» перед сборкой", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      ...PREVIEW_ALL,
      existingListId: "fav-existing",
    });
    favoritesApi.collectFavorites.mockResolvedValue({
      id: "fav-existing",
      slug: "moi-lyubimye-knigi",
      created: false,
      booksCount: 12,
    });
    renderUi({ variant: "tile" });
    await screen.findByText(/12 книг/);

    expect(screen.getByRole("button", { name: "Создать подборку" })).toHaveClass("bg-emerald-500");
    expect(screen.getByRole("button", { name: "Открыть подборку" })).toHaveClass("bg-slate-800");

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    expect(await screen.findByText("Заменит текущую раскладку. Продолжить?")).toBeInTheDocument();
    expect(favoritesApi.collectFavorites).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    await waitFor(() =>
      expect(screen.queryByText("Заменит текущую раскладку. Продолжить?")).toBeNull(),
    );
    expect(favoritesApi.collectFavorites).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Создать подборку" }));
    fireEvent.click(await screen.findByRole("button", { name: "Да" }));
    await waitFor(() => expect(favoritesApi.collectFavorites).toHaveBeenCalledWith(undefined));
  });

  it("пустой стейт: подсказка и кнопка создания листа", async () => {
    favoritesApi.getFavoritesPreview.mockResolvedValue({
      totalBooks: 0,
      totalLists: 0,
      covers: [],
      years: [],
      existingListId: null,
    } satisfies FavoritesPreview);
    const { onCreateClick } = renderUi({ variant: "tile" });

    expect(
      await screen.findByText("Положите книгу в верхний тир любого листа — она появится здесь"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Создать тир-лист" }));
    expect(onCreateClick).toHaveBeenCalledTimes(1);
  });
});
