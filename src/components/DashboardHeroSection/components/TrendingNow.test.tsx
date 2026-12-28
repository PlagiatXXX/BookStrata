import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ExternalNewsItem } from "@/lib/externalNewsApi";

// Мокаем внешние модули
vi.mock("@/lib/externalNewsApi", () => ({
  getExternalNews: vi.fn(),
}));

// Мокаем useQuery из react-query
const mockUseQuery = vi.fn();
vi.mock("@tanstack/react-query", () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}));

// Need to mock the CSS import
vi.mock("./TrendingNow.css", () => ({}));

import { TrendingNow } from "./TrendingNow";

const fakeNews: ExternalNewsItem[] = [
  {
    id: "1",
    title: "Новость 1",
    url: "https://example.com/1",
    source: "Source1",
    imageUrl: null,
    excerpt: "Описание 1",
    lang: "ru",
    publishedAt: "2026-06-18",
  },
  {
    id: "2",
    title: "Новость 2",
    url: "https://example.com/2",
    source: "Source2",
    imageUrl: null,
    excerpt: "Описание 2",
    lang: "ru",
    publishedAt: "2026-06-18",
  },
];

describe("TrendingNow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("открывает раздел новостей через роутер, сохраняя якорь", () => {
    mockUseQuery.mockReturnValue({
      data: fakeNews,
      isLoading: false,
    });

    function Community() {
      return <span>{useLocation().hash}</span>;
    }
    render(<MemoryRouter><Routes>
      <Route path="/" element={<TrendingNow />} />
      <Route path="/community" element={<Community />} />
    </Routes></MemoryRouter>);

    const link = screen.getByRole("link", { name: /все новости/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/community#news");
    fireEvent.click(link);
    expect(screen.getByText("#news")).toBeVisible();
  });

  it("возвращает null при isLoading", () => {
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
    });

    const { container } = render(<TrendingNow />);
    expect(container.innerHTML).toBe("");
  });

  it("возвращает null при пустом массиве новостей", () => {
    mockUseQuery.mockReturnValue({
      data: [],
      isLoading: false,
    });

    const { container } = render(<TrendingNow />);
    expect(container.innerHTML).toBe("");
  });

  it("рендерит заголовок секции", () => {
    mockUseQuery.mockReturnValue({
      data: fakeNews,
      isLoading: false,
    });

    render(<TrendingNow />, { wrapper: MemoryRouter });
    expect(screen.getByText("Сейчас обсуждают")).toBeInTheDocument();
  });

  it("рендерит карточки новостей", () => {
    mockUseQuery.mockReturnValue({
      data: fakeNews,
      isLoading: false,
    });

    render(<TrendingNow />, { wrapper: MemoryRouter });
    expect(screen.getByText("Новость 1")).toBeInTheDocument();
    expect(screen.getByText("Новость 2")).toBeInTheDocument();
  });

  it("не рендерит кнопку (раньше был navigate)", () => {
    mockUseQuery.mockReturnValue({
      data: fakeNews,
      isLoading: false,
    });

    render(<TrendingNow />, { wrapper: MemoryRouter });

    // В компоненте не должно быть <button>
    const buttons = screen.queryAllByRole("button");
    expect(buttons).toHaveLength(0);
  });
});
