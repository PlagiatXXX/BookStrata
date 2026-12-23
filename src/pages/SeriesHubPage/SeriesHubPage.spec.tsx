import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import SeriesHubPage from "./SeriesHubPage";
import type { PublicSeriesListResult } from "@/lib/seriesApi";

const listSeriesMock = vi.fn();

vi.mock("@/lib/seriesApi", () => ({
  listSeries: (...args: unknown[]) => listSeriesMock(...args),
}));

vi.mock("@/ui/Header", () => ({ Header: () => <div data-testid="header" /> }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <div data-testid="footer" /> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));

const SAMPLE_LIST: PublicSeriesListResult = {
  items: [
    {
      id: 1,
      name: "Гарри Поттер",
      slug: "garri-potter",
      description: "История юного волшебника.",
      coverImageUrl: null,
      authorId: 10,
      author: { id: 10, name: "Джоан Роулинг", slug: "dzhoan-rouling" },
      booksCount: 8,
      previewCovers: ["https://cdn.example.com/hp1.webp", "https://cdn.example.com/hp2.webp"],
      avgRating: 9.1,
      yearRange: { from: 1997, to: 2016 },
      genres: ["Фэнтези"],
      createdAt: "2026-11-28T00:00:00.000Z",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
    {
      id: 2,
      name: "Дюна",
      slug: "dyuna",
      description: null,
      coverImageUrl: "https://cdn.example.com/dune.webp",
      authorId: 11,
      author: { id: 11, name: "Фрэнк Герберт", slug: "frenk-gerbert" },
      booksCount: 6,
      previewCovers: ["https://cdn.example.com/dune.webp"],
      avgRating: 8.8,
      yearRange: { from: 1965, to: 1985 },
      genres: ["Научная фантастика"],
      createdAt: "2026-11-28T00:00:00.000Z",
      updatedAt: "2026-11-28T00:00:00.000Z",
    },
  ],
  total: 2,
  page: 1,
  limit: 48,
  availableGenres: ["Фэнтези", "Научная фантастика"],
};

function renderHub() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/series"]}>
          <Routes>
            <Route path="/series" element={<SeriesHubPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("SeriesHubPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит заголовок, карточки циклов со ссылками на /series/:slug и фильтры жанров", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    const hpLink = await screen.findByRole("link", { name: /Гарри Поттер/i });
    expect(
      screen.getByRole("heading", { level: 1, name: /книжные циклы/i }),
    ).toBeInTheDocument();
    expect(hpLink).toHaveAttribute("href", "/series/garri-potter");
    expect(screen.getByText("8 книг")).toBeInTheDocument();
    expect(screen.getByText("1997–2016")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Фэнтези" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Научная фантастика" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Фэнтези" })).toHaveAttribute("href", "/topics/fantasy");
    expect(screen.getByRole("link", { name: "Научная фантастика" })).toHaveAttribute("href", "/topics/sci-fi");
  });

  it("позволяет клавиатурой перейти к сортировке и выбрать вариант", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    const search = await screen.findByRole("searchbox", {
      name: "Поиск по циклам и авторам",
    });
    search.focus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "По рейтингу" })).toHaveFocus();
    await userEvent.tab();
    const booksSort = screen.getByRole("button", { name: "По числу книг" });
    expect(booksSort).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(booksSort).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: "books" }),
      );
    });
  });

  it("переключает жанровый фильтр клавишей Space", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    const fantasy = await screen.findByRole("button", { name: "Фэнтези" });
    fantasy.focus();
    await userEvent.keyboard(" ");
    expect(fantasy).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ genre: "Фэнтези" }),
      );
    });

    const allGenres = screen.getByRole("button", { name: "Все жанры" });
    allGenres.focus();
    await userEvent.keyboard(" ");
    expect(allGenres).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ genre: undefined }),
      );
    });
  });

  it("объявляет обновление результатов при запросе с фильтром", async () => {
    let resolveFiltered!: (value: PublicSeriesListResult) => void;
    listSeriesMock
      .mockResolvedValueOnce(SAMPLE_LIST)
      .mockImplementationOnce(
        () => new Promise<PublicSeriesListResult>((resolve) => {
          resolveFiltered = resolve;
        }),
      );
    renderHub();

    await userEvent.click(await screen.findByRole("button", { name: "Фэнтези" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Обновляем каталог циклов");
    expect(screen.getByRole("region", { name: "Результаты каталога циклов" })).toHaveAttribute(
      "aria-busy",
      "true",
    );

    resolveFiltered(SAMPLE_LIST);
    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Результаты каталога циклов" })).toHaveAttribute(
        "aria-busy",
        "false",
      );
    });
  });

  it("переключает фильтр по жанру и сортировку через API", async () => {
    listSeriesMock.mockResolvedValue(SAMPLE_LIST);
    renderHub();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Фэнтези" })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Фэнтези" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ genre: "Фэнтези" }),
      );
    });

    await userEvent.click(screen.getByRole("button", { name: "По числу книг" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ sort: "books" }),
      );
    });
  });

  it("дебаунсит поиск 250 мс и сбрасывает страницу после изменения запроса", async () => {
    listSeriesMock.mockResolvedValue({ ...SAMPLE_LIST, total: 100 });
    renderHub();
    await userEvent.click(await screen.findByRole("button", { name: "Вперёд" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    });
    const search = screen.getByRole("searchbox", { name: "Поиск по циклам и авторам" });

    vi.useFakeTimers();
    try {
      fireEvent.change(search, { target: { value: "дюна" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(249);
      });
      expect(listSeriesMock).not.toHaveBeenCalledWith(
        expect.objectContaining({ q: "дюна" }),
      );

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ q: "дюна", page: 1 }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("переходит по страницам и сбрасывает страницу при смене жанра или сортировки", async () => {
    listSeriesMock.mockResolvedValue({ ...SAMPLE_LIST, total: 100 });
    renderHub();

    const next = await screen.findByRole("button", { name: "Вперёд" });
    const previous = screen.getByRole("button", { name: "Назад" });
    expect(previous).toBeDisabled();
    expect(next.className).toContain("focus-visible:ring-2");
    next.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenCalledWith(
        expect.objectContaining({ page: 2 }),
      );
    });
    expect(screen.getByText("Страница 2 из 3")).toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.getByText("Страница 3 из 3")).toBeInTheDocument();
    });
    expect(next).toBeDisabled();
    expect(previous).toBeEnabled();
    previous.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(screen.getByText("Страница 2 из 3")).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole("button", { name: "Фэнтези" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, genre: "Фэнтези" }),
      );
    });

    await userEvent.click(screen.getByRole("button", { name: "Вперёд" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, genre: "Фэнтези" }),
      );
    });
    await userEvent.click(screen.getByRole("button", { name: "По числу книг" }));
    await waitFor(() => {
      expect(listSeriesMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, genre: "Фэнтези", sort: "books" }),
      );
    });
  });

  it("объявляет смену страницы и сохраняет фокус на пагинации при загрузке", async () => {
    let resolvePage!: (value: PublicSeriesListResult) => void;
    listSeriesMock
      .mockResolvedValueOnce({ ...SAMPLE_LIST, total: 100 })
      .mockImplementationOnce(
        () => new Promise<PublicSeriesListResult>((resolve) => {
          resolvePage = resolve;
        }),
      );
    renderHub();

    const next = await screen.findByRole("button", { name: "Вперёд" });
    next.focus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("status")).toHaveTextContent("Обновляем каталог циклов");
    expect(next).toHaveFocus();
    expect(screen.getByText("Страница 2 из 3")).toHaveAttribute("aria-live", "polite");

    resolvePage({ ...SAMPLE_LIST, total: 100, page: 2 });
    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getByText("Страница 2 из 3")).toBeInTheDocument();
      expect(next).toHaveFocus();
    });
  });

  it("позволяет повторить загрузку каталога после ошибки API", async () => {
    listSeriesMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(SAMPLE_LIST);
    renderHub();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Не удалось загрузить каталог циклов",
    );
    await userEvent.click(screen.getByRole("button", { name: "Попробовать снова" }));

    expect(await screen.findByRole("link", { name: /Гарри Поттер/i })).toHaveAttribute(
      "href",
      "/series/garri-potter",
    );
    expect(listSeriesMock).toHaveBeenCalledTimes(2);
  });

  it("при первой загрузке показывает skeleton с резервом места под счётчик и жанры, а не спиннер", async () => {
    let resolveList!: (value: PublicSeriesListResult) => void;
    listSeriesMock.mockImplementationOnce(
      () =>
        new Promise<PublicSeriesListResult>((resolve) => {
          resolveList = resolve;
        }),
    );
    const { container } = renderHub();

    // Спиннера во всю страницу нет — layout не «прыгает» при появлении данных:
    // счётчик и блок жанров занимают место уже в loading-состоянии.
    expect(container.querySelector("[data-loading]")).toBeNull();
    expect(screen.getByTestId("series-count-placeholder")).toBeInTheDocument();
    expect(screen.getByTestId("genre-filters-skeleton")).toBeInTheDocument();
    expect(screen.getByTestId("series-grid-skeleton")).toBeInTheDocument();

    resolveList(SAMPLE_LIST);
    expect(await screen.findByRole("link", { name: /Гарри Поттер/i })).toHaveAttribute(
      "href",
      "/series/garri-potter",
    );
    expect(screen.queryByTestId("series-grid-skeleton")).not.toBeInTheDocument();
  });

  it("показывает пустое состояние при отсутствии совпадений", async () => {
    listSeriesMock.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 48,
      availableGenres: [],
    });
    renderHub();

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /циклы по вашему запросу не найдены/i,
      );
    });
  });
});
