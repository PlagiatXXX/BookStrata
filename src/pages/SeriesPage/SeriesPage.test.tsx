import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import SeriesPage from "./SeriesPage";
import { buildSeriesJsonLd } from "./seo";
import type { SeriesDetail } from "@/lib/seriesApi";

const getSeriesMock = vi.fn();

vi.mock("@/lib/seriesApi", () => ({
  getSeries: (...args: unknown[]) => getSeriesMock(...args),
}));

vi.mock("@/ui/Header", () => ({ Header: () => <div data-testid="header" /> }));
vi.mock("@/ui/Footer", () => ({ Footer: () => <div data-testid="footer" /> }));
vi.mock("@/ui/MobileBottomNav", () => ({ MobileBottomNav: () => null }));

const SAMPLE_SERIES: SeriesDetail = {
  id: 1,
  name: "Ведьмак",
  slug: "vedmak",
  description: "Фэнтези-цикл Анджея Сапковского.",
  coverImageUrl: null,
  authorId: 7,
  author: { id: 7, name: "Анджей Сапковский", slug: "andzhej-sapkovskij" },
  createdAt: "2026-11-28T00:00:00.000Z",
  updatedAt: "2026-11-28T00:00:00.000Z",
  books: [
    {
      id: 10,
      slug: "poslednee-zhelanie",
      title: "Последнее желание",
      author: "Анджей Сапковский",
      coverImageUrl: "https://cdn.example.com/1.jpg",
      genre: "Фэнтези",
      rating: 9.2,
      publishedYear: 1993,
      ageRating: "16+",
      seriesOrder: 1,
    },
    {
      id: 11,
      slug: "mech-prednaznacheniya",
      title: "Меч предназначения",
      author: "Анджей Сапковский",
      coverImageUrl: "https://cdn.example.com/2.jpg",
      genre: "Фэнтези",
      rating: 9.0,
      publishedYear: 1992,
      ageRating: "16+",
      seriesOrder: 2,
    },
  ],
};

function renderPage(initialEntry = "/series/vedmak") {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/series/:slug" element={<SeriesPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("SeriesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит название цикла, описание, автора и книги по порядку с бейджами №N", async () => {
    getSeriesMock.mockResolvedValue(SAMPLE_SERIES);
    renderPage("/series/vedmak?from=mech-prednaznacheniya");

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Ведьмак" })).toBeInTheDocument();
    });

    expect(screen.getByText("Фэнтези-цикл Анджея Сапковского.")).toBeInTheDocument();
    expect(screen.getByText("№1")).toBeInTheDocument();
    expect(screen.getByText("№2")).toBeInTheDocument();
    expect(screen.getByText("Последнее желание")).toBeInTheDocument();
    expect(screen.getByText("Меч предназначения")).toBeInTheDocument();
    expect(screen.getByText("Текущая книга")).toBeInTheDocument();
  });

  it("показывает пустое состояние, если в цикле нет книг", async () => {
    getSeriesMock.mockResolvedValue({ ...SAMPLE_SERIES, books: [] });
    renderPage("/series/vedmak");

    await waitFor(() => {
      expect(
        screen.getByText("В цикле пока нет опубликованных книг."),
      ).toBeInTheDocument();
    });
  });

  it("показывает 404, если цикл не найден", async () => {
    getSeriesMock.mockResolvedValue(null);
    renderPage("/series/unknown-series");

    await waitFor(() => {
      expect(screen.getByText(/404|не найдена/i)).toBeInTheDocument();
    });
  });

  it("формирует валидный JSON-LD BookSeries с hasPart", () => {
    const ld = buildSeriesJsonLd(SAMPLE_SERIES, "https://cdn.example.com/1.jpg");
    expect(ld["@type"]).toBe("BookSeries");
    expect(ld["@id"]).toBe("https://bookstrata.ru/series/vedmak#series");
    expect(ld.author).toMatchObject({
      "@id": "https://bookstrata.ru/authors/andzhej-sapkovskij#person",
      url: "https://bookstrata.ru/authors/andzhej-sapkovskij",
    });
    expect(ld.name).toBe("Ведьмак");
    expect(ld.hasPart).toMatchObject([
      { "@id": "https://bookstrata.ru/books/poslednee-zhelanie#book", name: "Последнее желание", position: 1 },
      { "@id": "https://bookstrata.ru/books/mech-prednaznacheniya#book", position: 2 },
    ]);
  });

  it("не добавляет к связанной книге фиктивного автора из строки с именами соавторов", () => {
    const ld = buildSeriesJsonLd({
      ...SAMPLE_SERIES,
      books: [{ ...SAMPLE_SERIES.books[0], author: "Первый, Второй" }],
    }, null);
    const [book] = ld.hasPart as Record<string, unknown>[];
    expect(book["@id"]).toBe("https://bookstrata.ru/books/poslednee-zhelanie#book");
    expect(book).not.toHaveProperty("author");
    expect(ld.author).toMatchObject({ name: "Анджей Сапковский" });
  });

  it("не подменяет номер индексом в списке и не придумывает ссылки, если slug неизвестен", () => {
    const ld = buildSeriesJsonLd({
      ...SAMPLE_SERIES,
      author: { id: 7, name: "Анджей Сапковский", slug: null },
      books: [
        { ...SAMPLE_SERIES.books[0], slug: null, seriesOrder: null },
        { ...SAMPLE_SERIES.books[1], seriesOrder: 1.5 },
      ],
    }, null);
    const books = ld.hasPart as Record<string, unknown>[];
    expect(books[0]).not.toHaveProperty("position");
    expect(books[0]).not.toHaveProperty("@id");
    expect(books[0]).not.toHaveProperty("url");
    expect(books[1].position).toBe("1.5");
    expect(ld.author).toEqual({ "@type": "Person", name: "Анджей Сапковский" });
  });

  it("рендерит summary, возрастной рейтинг, бейджи характера, авто-лид, блок Reading DNA и FAQ", async () => {
    getSeriesMock.mockResolvedValue({
      ...SAMPLE_SERIES,
      description: null,
      books: [
        {
          ...SAMPLE_SERIES.books[0],
          seriesRole: "main",
          summary: "Мрачное начало истории о ведьмаке Геральте с фокусом на моральных дилеммах.",
          summarySource: "dna",
          dnaAxes: {
            storyFocus: 35,
            emotionalWeight: 50,
            pace: 30,
            darkness: 55,
            scope: 45,
            complexity: 45,
          },
          readingMeta: {
            pace: "Динамичный",
            difficulty: "Средняя сложность",
          },
        },
        {
          ...SAMPLE_SERIES.books[1],
          seriesRole: "main",
          summary: "Сборник рассказов о предназначении и взрослении Цири.",
          summarySource: "hook",
          dnaAxes: {
            storyFocus: 45,
            emotionalWeight: 70,
            pace: 35,
            darkness: 75,
            scope: 65,
            complexity: 55,
          },
          readingMeta: {
            pace: "Размеренный",
          },
        },
      ],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <HelmetProvider>
        <QueryClientProvider client={qc}>
          <MemoryRouter
            initialEntries={[
              { pathname: "/series/vedmak", state: { fromBookSlug: "poslednee-zhelanie" } },
            ]}
          >
            <Routes>
              <Route path="/series/:slug" element={<SeriesPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </HelmetProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Ведьмак" })).toBeInTheDocument();
    });

    // Авто-лид при пустом description
    expect(screen.getByText(/включает 2 книги/i)).toBeInTheDocument();
    // Сводка анализа книг
    expect(
      screen.getByText("Мрачное начало истории о ведьмаке Геральте с фокусом на моральных дилеммах."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Сборник рассказов о предназначении и взрослении Цири."),
    ).toBeInTheDocument();
    // Возрастной рейтинг и бейджи характера
    expect(screen.getAllByText("16+").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Динамичный")).toBeInTheDocument();
    // Блок Reading DNA цикла
    expect(
      screen.getByRole("heading", { name: /характер и эволюция цикла/i }),
    ).toBeInTheDocument();
    // FAQ-секция
    expect(
      screen.getByRole("heading", { name: /частые вопросы о цикле/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Сколько книг в цикле «Ведьмак»?")).toBeInTheDocument();
    // Подсветка через location.state
    expect(screen.getByText("Текущая книга")).toBeInTheDocument();
    // Крошка на хаб циклов
    expect(screen.getByRole("link", { name: "Циклы книг" })).toHaveAttribute("href", "/series");
    // Жанры кликабельны и ведут в соответствующий топик
    const genreLinks = screen.getAllByRole("link", { name: "Фэнтези" });
    expect(genreLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of genreLinks) {
      expect(link).toHaveAttribute("href", "/topics/fantasy");
    }
  });
});
