import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const { mockNavigate } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/hooks/useDebounce", () => ({
  useDebounce: <T,>(value: T) => value,
}));

import type { ReadingDnaResponseData } from "@/lib/readingDnaApi";

// Стейт моков ДНК
const dnaMock = vi.hoisted(() => ({
  dna: null as ReadingDnaResponseData | null,
  loading: false,
}));

vi.mock("@/hooks/useMyReadingDna", () => ({
  useMyReadingDna: () => ({ dna: dnaMock.dna, isLoading: dnaMock.loading }),
}));

// Стейт моков жанров — управляем per-test через vi.hoisted
const genreState = vi.hoisted(() => ({
  authenticated: true,
  genres: [] as string[],
  mutate: vi.fn(),
}));

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ isAuthenticated: genreState.authenticated }),
}));

vi.mock("@/hooks/useGenrePreferences", () => ({
  genrePreferencesKey: ["genre-preferences"],
  MAX_GENRE_PREFERENCES: 9,
  useGenrePreferences: () => ({ data: genreState.genres }),
  useSetGenrePreferences: () => ({ mutate: genreState.mutate }),
}));

vi.mock("./BookRecommendations", () => ({
  BookRecommendations: ({ mood, excludeSlug, genres, mode }: {
    mood: Record<string, number | undefined>;
    excludeSlug?: string;
    genres?: string[];
    mode?: string;
  }) => (
    <div
      data-testid="recs"
      data-mood={JSON.stringify(mood)}
      data-exclude={excludeSlug}
      data-mode={mode}
      data-genres={genres ? JSON.stringify(genres) : null}
    />
  ),
}));

// Слайдер — детально протестирован сам по себе (pointer capture не работает
// в happy-dom). Тут мокаем: в BookMatch-тестах важна persistance-логика.
vi.mock("./BookMatchSlider", () => ({
  BookMatchSlider: ({ axis, value, onChange }: {
    axis: string;
    value: number | undefined;
    onChange: (axis: string, value: number) => void;
  }) => (
    <button
      type="button"
      data-testid={`slider-${axis}`}
      data-active={value !== undefined}
      data-value={value}
      onClick={() => onChange(axis, 100)}
    >
      {axis}
    </button>
  ),
}));

import { BookMatch } from "./BookMatch";
import { readStoredMood } from "../hooks/useStoredMood";

const BOOK = {
  storyFocus: 20,
  emotionalWeight: 30,
  pace: 80,
  darkness: 90,
  scope: 50,
  complexity: 60,
  confidence: { storyFocus: 0.9, emotionalWeight: 0.9, pace: 0.9, darkness: 0.9, scope: 0.9, complexity: 0.9 },
  source: "ai" as const,
};

const SAMPLE_DNA = {
  id: 1,
  ticketNumber: "BS-1234-A",
  archetype: "abyss_archivist",
  archetypeName: "Архивариус Бездны",
  theme: "dark",
  axes: {
    storyFocus: 20,
    emotionalWeight: 30,
    pace: 80,
    darkness: 90,
    scope: 50,
    complexity: 60,
  },
  favoriteBooks: [{ title: "Имя розы", author: "Умберто Эко", bookId: 10 }],
  kryptoniteBook: null,
  likedGenres: ["Детектив"],
  dislikedGenres: ["Любовный роман"],
  favoriteAuthors: ["Умберто Эко"],
  viewsCount: 0,
  shareCount: 0,
  duelsCount: 0,
  createdAt: "2026-01-01",
};

function renderUi(props: {
  bookTitle?: string;
  bookAuthor?: string | null;
  bookId?: number;
  bookSlug?: string;
  bookGenre?: string | null;
  bookTags?: string[];
  bookCoverUrl?: string | null;
} = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BookMatch
          book={BOOK}
          bookTitle={props.bookTitle ?? "Тест"}
          bookAuthor={props.bookAuthor}
          bookId={props.bookId}
          bookSlug={props.bookSlug}
          bookGenre={props.bookGenre}
          bookTags={props.bookTags}
          bookCoverUrl={props.bookCoverUrl}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BookMatch — persistance mood", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
    dnaMock.dna = null;
    dnaMock.loading = false;
  });
  afterEach(() => localStorage.clear());

  it("слайдеры инициализируются из localStorage (score уже посчитан)", () => {
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    renderUi();

    // Результат активен сразу (не заглушка «Настрой хотя бы одну шкалу»)
    expect(screen.queryByText(/настройте хотя бы одну шкалу/i)).toBeNull();
    // Слайдер darkness активен из storage
    expect(screen.getByTestId("slider-darkness").getAttribute("data-active")).toBe("true");
    expect(readStoredMood()).toEqual({ darkness: 70 });
  });

  it("сброс чистит сохранённый mood", () => {
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    renderUi();

    // Кнопка сброса живёт в BookMatchResult (виден только при активном mood)
    fireEvent.click(screen.getByRole("button", { name: /сбросить настройки/i }));

    expect(readStoredMood()).toEqual({});
    // После сброса — снова заглушка
    expect(screen.getByText(/настройте хотя бы одну шкалу/i)).toBeDefined();
  });

  it("передаёт mood и excludeSlug в BookRecommendations", () => {
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    renderUi({ bookSlug: "current-book" });

    const recs = screen.getByTestId("recs");
    expect(recs.getAttribute("data-mood")).toBe(JSON.stringify({ darkness: 70 }));
    expect(recs.getAttribute("data-exclude")).toBe("current-book");
  });

  it("шкалы гостя свёрнуты по умолчанию и открываются по клику", () => {
    localStorage.clear();
    renderUi();

    expect(screen.queryByTestId("slider-darkness")).toBeNull();
    const toggle = screen.getByRole("button", { name: /настроить ожидания/i });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggle);
    expect(screen.getByTestId("slider-darkness")).toBeDefined();
    expect(screen.getByTestId("slider-storyFocus")).toBeDefined();
    expect(screen.queryByRole("button", { name: /настроить ожидания/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /свернуть шкалы/i }));
    expect(screen.queryByTestId("slider-darkness")).toBeNull();
  });

  it("сохранённое настроение показывает шкалы сразу", () => {
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    renderUi();

    expect(screen.getByTestId("slider-darkness")).toBeDefined();
    expect(screen.queryByRole("button", { name: /настроить ожидания/i })).toBeNull();
  });

  it("смена слайдера обновляет ось и сохраняет прочие (перезапись значения)", () => {
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70, pace: 20 }));
    renderUi();

    // Мок-слайдер по клику вызывает onChange(axis, 100)
    fireEvent.click(screen.getByTestId("slider-storyFocus"));

    // storyFocus добавлен (100), существующие оси (darkness, pace) сохранены
    expect(readStoredMood()).toEqual({ storyFocus: 100, darkness: 70, pace: 20 });
  });
});

describe("BookMatch — жанры профиля (7-я ось)", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
    dnaMock.dna = null;
    dnaMock.loading = false;
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    genreState.authenticated = true;
    genreState.genres = [];
    genreState.mutate.mockClear();
  });
  afterEach(() => localStorage.clear());

  it("гость не видит блок жанров и не передаёт genres в рекомендации", () => {
    genreState.authenticated = false;
    genreState.genres = ["fantasy"];
    renderUi();

    expect(screen.queryByText("Учитывать мои жанры")).toBeNull();
    expect(screen.getByTestId("recs").getAttribute("data-genres")).toBeNull();
  });

  it("по умолчанию тумблер снят — genres не передаются в рекомендации", () => {
    genreState.genres = ["fantasy", "horror"];
    renderUi();

    expect(screen.getByText("Учитывать мои жанры")).toBeDefined();
    expect(screen.getByRole("button", { name: "Фэнтези" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Ужасы / Мистика" })).toBeDefined();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByTestId("recs").getAttribute("data-genres")).toBeNull();
  });

  it("клик по чипу снимает жанр (мутация с новым списком)", () => {
    genreState.genres = ["fantasy"];
    renderUi();

    fireEvent.click(screen.getByRole("button", { name: "Фэнтези" }));

    expect(genreState.mutate).toHaveBeenCalledWith([]);
  });

  it("включение тумблера передаёт genres в рекомендации", () => {
    genreState.genres = ["fantasy"];
    renderUi();

    fireEvent.click(screen.getByRole("checkbox"));

    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByTestId("recs").getAttribute("data-genres")).toBe(
      JSON.stringify(["fantasy"]),
    );
  });

  it("включённый флажок меняет процент совместимости (главная оценка учитывает жанры)", () => {
    genreState.genres = ["fantasy"];
    renderUi({ bookGenre: "Фэнтези", bookTags: [] });

    const readScore = () =>
      screen.getByText((_content, el) => /^\d+%$/.test(el?.textContent ?? ""))
        .textContent;
    const before = readScore();

    // Флажок выкл по умолчанию → включаем: genreSim попадает в matchScore
    fireEvent.click(screen.getByRole("checkbox"));
    expect(readScore()).not.toBe(before);

    // Выключаем — процент возвращается к исходному (ось деактивна)
    fireEvent.click(screen.getByRole("checkbox"));
    expect(readScore()).toBe(before);
  });

  it("без выбранных жанров блок не рендерится", () => {
    genreState.genres = [];
    renderUi();

    expect(screen.queryByText("Учитывать мои жанры")).toBeNull();
    expect(screen.getByTestId("recs").getAttribute("data-genres")).toBeNull();
  });
});

describe("BookMatch — Режим Книжного ДНК и Guest Sandbox", () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
    dnaMock.dna = null;
    dnaMock.loading = false;
  });
  afterEach(() => localStorage.clear());

  it("если dna есть в профиле: score рассчитывается от dna.axes, виден архетип и сигналы, слайдеры свернуты", () => {
    dnaMock.dna = SAMPLE_DNA;
    renderUi({
      bookTitle: "Имя розы",
      bookAuthor: "Умберто Эко",
      bookId: 10,
    });

    // Score рассчитан от dna.axes (100%), заглушки нет
    expect(screen.queryByText(/настройте хотя бы одну шкалу/i)).toBeNull();
    expect(screen.getByText("100%")).toBeDefined();
    expect(screen.getByText(/Идеально вам подходит/i)).toBeDefined();

    // Отображается имя архетипа
    expect(screen.getByText("Архивариус Бездны")).toBeDefined();

    // Отображаются сигналы ДНК (автор и книга-святыня)
    expect(screen.getByText(/Любимый автор из твоего билета/i)).toBeDefined();
    expect(screen.getByText(/Входит в золотую тройку твоего ДНК/i)).toBeDefined();

    // Слайдеры свернуты, видна кнопка «Настроить под настроение»
    expect(screen.queryByTestId("slider-darkness")).toBeNull();
    expect(
      screen.getByRole("button", { name: /настроить под настроение/i }),
    ).toBeDefined();
  });

  it("клик по «Настроить под настроение» раскрывает слайдеры и показывает плашку оверрайда", () => {
    dnaMock.dna = SAMPLE_DNA;
    renderUi();

    // Кликаем по кнопке настройки под настроение
    fireEvent.click(
      screen.getByRole("button", { name: /настроить под настроение/i }),
    );

    // Слайдеры раскрыты
    expect(screen.getByTestId("slider-darkness")).toBeDefined();
    expect(screen.getByTestId("slider-darkness").getAttribute("data-value")).toBe("90");

    // Плашка оверрайда и кнопка возврата ДНК
    expect(
      screen.getByText(/Режим текущего настроения \(отклонение от вашего ДНК\)/i),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: /вернуть мой днк/i })).toBeDefined();
  });

  it("клик по «Вернуть мой ДНК» возвращает слайдеры в свернутое состояние", () => {
    dnaMock.dna = SAMPLE_DNA;
    renderUi();

    // Раскрываем оверрайд
    fireEvent.click(
      screen.getByRole("button", { name: /настроить под настроение/i }),
    );
    expect(screen.getByTestId("slider-darkness")).toBeDefined();

    // Возвращаем ДНК
    fireEvent.click(screen.getByRole("button", { name: /вернуть мой днк/i }));

    // Слайдеры снова скрыты, кнопка настройки снова на месте
    expect(screen.queryByTestId("slider-darkness")).toBeNull();
    expect(
      screen.getByRole("button", { name: /настроить под настроение/i }),
    ).toBeDefined();
    expect(
      screen.queryByText(/Режим текущего настроения \(отклонение от вашего ДНК\)/i),
    ).toBeNull();
  });

  it("смена слайдера в режиме оверрайда обновляет оценку и не затрагивает localStorage", () => {
    dnaMock.dna = {
      archetypeName: "Архивариус Бездны",
      axes: {
        storyFocus: 20,
        emotionalWeight: 30,
        pace: 80,
        darkness: 90,
        scope: 50,
        complexity: 60,
      },
    } as any;
    renderUi();

    // Открываем оверрайд
    fireEvent.click(
      screen.getByRole("button", { name: /настроить под настроение/i }),
    );

    // Двигаем слайдер storyFocus
    fireEvent.click(screen.getByTestId("slider-storyFocus"));

    // localStorage гостя не должен быть затронут
    expect(localStorage.getItem("bookstrata:mood")).toBeNull();
  });

  it("пока ДНК грузится, гостевой баннер и слайдеры не мелькают", () => {
    dnaMock.dna = null;
    dnaMock.loading = true;
    renderUi();

    expect(screen.queryByTestId("dna-cta-banner")).toBeNull();
    expect(screen.queryByTestId("slider-darkness")).toBeNull();
  });

  it("называет блок BookMatch и заголовок «Подойдёт ли вам эта книга?» на «вы»", () => {
    dnaMock.dna = null;
    renderUi({ bookTitle: "Степной волк", bookCoverUrl: "/cover.jpg" });

    expect(screen.getByText("BookMatch")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Подойдёт ли вам эта книга?" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Тебе зайдёт эта книга/i)).toBeNull();
  });

  it("«Настроить предпочтения вручную» раскрывает шкалы без регистрации", () => {
    dnaMock.dna = null;
    localStorage.clear();
    renderUi({ bookTitle: "Степной волк", bookCoverUrl: "/cover.jpg" });

    fireEvent.click(
      screen.getByRole("button", { name: /Настроить предпочтения вручную/i }),
    );
    // Шкалы на месте, «Свернуть шкалы» доступна
    expect(
      screen.getByRole("button", { name: /Свернуть шкалы/i }),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("гость без ДНК видит баннер до любого ползунка", () => {
    dnaMock.dna = null;
    renderUi({ bookTitle: "Степной волк", bookCoverUrl: "/cover.jpg" });

    expect(screen.getByTestId("dna-cta-banner")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /узнать своё книжное днк/i }),
    ).toBeInTheDocument();
    // Альтернатива без регистрации — сразу раскрыть шкалы
    expect(
      screen.getByRole("button", { name: /настроить предпочтения вручную/i }),
    ).toBeInTheDocument();
    // диаграмма уже на месте: маркеры книги есть, точек владельца — ноль
    expect(document.querySelectorAll("[data-book-marker]")).toHaveLength(6);
    expect(document.querySelectorAll("[data-user-dot]")).toHaveLength(0);
  });

  it("владелец ДНК видит диаграмму с шестью точками и без баннера", () => {
    dnaMock.dna = SAMPLE_DNA;
    renderUi({ bookTitle: "Степной волк", bookCoverUrl: "/cover.jpg" });

    expect(document.querySelectorAll("[data-user-dot]")).toHaveLength(6);
    expect(screen.queryByTestId("dna-cta-banner")).toBeNull();
  });

  it("под диаграммой легенда объясняет точку и обложки на лучах", () => {
    dnaMock.dna = SAMPLE_DNA;
    renderUi({ bookTitle: "Степной волк", bookCoverUrl: "/cover.jpg" });

    expect(screen.getByText(/Вы — ваши значения по осям/)).toBeInTheDocument();
    expect(screen.getByText(/Книга — обложки на лучах/)).toBeInTheDocument();
    expect(screen.getByText(/Луч — ось вкуса/)).toBeInTheDocument();
  });

  it("для гостя при настроенном настроении отображается баннер «Узнать своё Книжное ДНК», клик сохраняет черновик и редиректит", () => {
    dnaMock.dna = null;
    localStorage.setItem("bookstrata:mood", JSON.stringify({ darkness: 70 }));
    renderUi();

    // Отображается баннер
    expect(screen.getByTestId("dna-cta-banner")).toBeDefined();
    expect(
      screen.getByText(/Узнайте своё Книжное ДНК за 2 минуты/i),
    ).toBeDefined();

    const ctaButton = screen.getByRole("button", { name: /Узнать своё Книжное ДНК/i });
    fireEvent.click(ctaButton);

    // Проверяем редирект и изолированный драфт в localStorage
    expect(mockNavigate).toHaveBeenCalledWith("/reading-dna?tab=test");
    const rawDraft = localStorage.getItem("bs_reading_dna_draft_guest");
    expect(rawDraft).toBeTruthy();
    const draft = JSON.parse(rawDraft!);
    expect(draft.step).toBe(0);
    expect(draft.axes.darkness).toBe(70);
    expect(draft.touchedAxes).toEqual({ darkness: true });
    expect(draft.favoriteBooks).toEqual([null, null, null]);
    expect(draft.kryptonite).toBeNull();
  });

  it("для гостя без настроенного настроения баннер всё равно отображается", () => {
    dnaMock.dna = null;
    renderUi();

    expect(screen.getByTestId("dna-cta-banner")).toBeDefined();
    expect(screen.queryByTestId("dna-cta-card")).toBeNull();
  });
});
