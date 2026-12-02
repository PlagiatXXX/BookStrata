/// <reference types="vitest/globals" />

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RankingsSearchBar } from "./RankingsSearchBar";
import { SEARCH_HISTORY_KEY, readSearchHistory } from "@/utils/searchHistory";

const searchState = vi.hoisted(() => ({
  query: "",
  results: [] as Array<{
    id: number;
    slug: string;
    title: string;
    author: string | null;
    coverImageUrl: string | null;
    rating: number | null;
  }>,
  isOpen: false,
  activeIndex: -1,
}));

vi.mock("@/hooks/useCatalogSearch", () => ({
  useCatalogSearch: () => ({
    query: searchState.query,
    setQuery: vi.fn(),
    results: searchState.results,
    isLoading: false,
    isOpen: searchState.isOpen,
    setIsOpen: vi.fn(),
    activeIndex: searchState.activeIndex,
    setActiveIndex: vi.fn(),
  }),
}));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        {ui}
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe("RankingsSearchBar", () => {
  beforeEach(() => {
    localStorage.clear();
    searchState.query = "";
    searchState.results = [];
    searchState.isOpen = false;
    searchState.activeIndex = -1;
  });

  it("рендерит инпут с placeholder", () => {
    renderWithProviders(<RankingsSearchBar />);
    expect(screen.getByPlaceholderText("Найти книгу...")).toBeInTheDocument();
  });

  it("имеет правильный aria-label", () => {
    renderWithProviders(<RankingsSearchBar />);
    expect(screen.getByLabelText("Поиск книг в каталоге")).toBeInTheDocument();
  });

  it("показывает последние запросы при фокусе на пустом поле", () => {
    localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(["Дюна", "Пелевин"]),
    );
    renderWithProviders(<RankingsSearchBar />);

    fireEvent.focus(screen.getByLabelText("Поиск книг в каталоге"));

    expect(screen.getByText("Недавние запросы")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Дюна" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Пелевин" })).toBeInTheDocument();
  });

  it("клик по запросу открывает /search и поднимает его наверх истории", () => {
    localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(["Дюна", "Пелевин"]),
    );
    renderWithProviders(<RankingsSearchBar />);

    fireEvent.focus(screen.getByLabelText("Поиск книг в каталоге"));
    fireEvent.click(screen.getByRole("button", { name: "Пелевин" }));

    expect(screen.getByTestId("location").textContent).toBe(
      `/search?q=${encodeURIComponent("Пелевин")}&from=rankings`,
    );
    expect(readSearchHistory()).toEqual(["Пелевин", "Дюна"]);
  });

  it("удаляет отдельный запрос из истории", () => {
    localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(["Дюна", "Пелевин"]),
    );
    renderWithProviders(<RankingsSearchBar />);

    fireEvent.focus(screen.getByLabelText("Поиск книг в каталоге"));
    fireEvent.click(
      screen.getByRole("button", { name: "Удалить запрос «Дюна»" }),
    );

    expect(
      screen.queryByRole("button", { name: "Дюна" }),
    ).not.toBeInTheDocument();
    expect(readSearchHistory()).toEqual(["Пелевин"]);
  });

  it("очищает всю историю", () => {
    localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(["Дюна", "Пелевин"]),
    );
    renderWithProviders(<RankingsSearchBar />);

    fireEvent.focus(screen.getByLabelText("Поиск книг в каталоге"));
    fireEvent.click(screen.getByRole("button", { name: "Очистить" }));

    expect(screen.queryByText("Недавние запросы")).not.toBeInTheDocument();
    expect(readSearchHistory()).toEqual([]);
  });

  it("запоминает запрос при Enter и открывает /search", () => {
    searchState.query = "Дюна";
    renderWithProviders(<RankingsSearchBar />);

    const input = screen.getByLabelText("Поиск книг в каталоге");
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByTestId("location").textContent).toBe(
      `/search?q=${encodeURIComponent("Дюна")}&from=rankings`,
    );
    expect(readSearchHistory()).toEqual(["Дюна"]);
  });

  it("не показывает историю, когда уже введено 2+ символа", () => {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(["Дюна"]));
    searchState.query = "Га";
    searchState.isOpen = true;
    renderWithProviders(<RankingsSearchBar />);

    fireEvent.focus(screen.getByLabelText("Поиск книг в каталоге"));

    expect(screen.queryByText("Недавние запросы")).not.toBeInTheDocument();
  });
});
