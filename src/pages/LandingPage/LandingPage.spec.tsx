import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WaveTestRouter } from "@/test/WaveTestRouter";
import { HelmetProvider } from "react-helmet-async";
import LandingPage from "./LandingPage";
import * as wave from "@/ui/navigationWave/wave";
import { BookCover } from "./BookCover";
import { getFeaturedCollections } from "@/lib/collectionsApi";

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ isAuthenticated: false, isLoading: false }),
}));

vi.mock("@/lib/authApi", () => ({
  hasSession: () => false,
}));

vi.mock("@/lib/tierListApi", () => ({
  getPublicTierLists: vi.fn().mockResolvedValue({
    data: [
      {
        id: "tl-1",
        title: "Лучшее прочитанное за год",
        slug: "luchshee-za-god",
        booksCount: 12,
        likesCount: 3,
        coverImageUrl: null,
        user: { username: "reader1" },
      },
    ],
  }),
}));

vi.mock("@/lib/readingDnaApi", () => ({
  getPublicReadingTickets: vi.fn().mockResolvedValue([
    {
      ticketNumber: "BS-1111-A",
      customName: "Читатель",
      archetypeName: "Архитектор смыслов",
      motto: "Читаю, чтобы понять",
      theme: "dark",
      axes: {
        storyFocus: 80,
        emotionalWeight: 70,
        pace: 60,
        darkness: 50,
        scope: 75,
        complexity: 90,
      },
      ticketImageUrl: null,
      viewsCount: 5,
    },
  ]),
}));

vi.mock("@/lib/collectionsApi", () => ({
  getFeaturedCollections: vi.fn().mockResolvedValue([
    {
      id: "col-1",
      title: "Детективы для вечера",
      slug: "detektivy",
      excerpt: "Подборка детективов",
      bookCovers: [],
      coverImageUrl: null,
      books: {},
    },
  ]),
  getCollections: vi.fn().mockResolvedValue([]),
}));

function renderLanding() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <WaveTestRouter>
          <LandingPage />
        </WaveTestRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

describe("LandingPage Hero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // LandingBody монтируется в idle-окне: в тестах idle наступает сразу
    const w = window as unknown as {
      requestIdleCallback?: (cb: IdleRequestCallback, opts?: IdleRequestOptions) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    w.requestIdleCallback = (cb) =>
      window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 } as IdleDeadline), 0) as unknown as number;
    w.cancelIdleCallback = (id) => window.clearTimeout(id);
  });

  afterEach(() => {
    delete (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;
  });

  it("откладывает монтирование LandingBody до idle-окна (не блокирует загрузку главной)", async () => {
    const idleCallbacks: IdleRequestCallback[] = [];
    const w = window as unknown as {
      requestIdleCallback: (cb: IdleRequestCallback) => number;
      cancelIdleCallback: (id: number) => void;
    };
    w.requestIdleCallback = (cb) => {
      idleCallbacks.push(cb);
      return idleCallbacks.length;
    };
    w.cancelIdleCallback = () => {};

    renderLanding();
    expect(idleCallbacks.length).toBeGreaterThan(0);
    expect(screen.queryByText(/все экраны bookstrata — вживую/i)).toBeNull();

    await act(async () => {
      idleCallbacks.forEach((cb) =>
        cb({ didTimeout: false, timeRemaining: () => 50 } as IdleDeadline),
      );
    });

    expect(await screen.findByText(/все экраны bookstrata — вживую/i)).toBeInTheDocument();
  });

  it("при пререндере монтирует LandingBody сразу (SEO-снапшот)", () => {
    (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ = true;
    const idleCallbacks: IdleRequestCallback[] = [];
    const w = window as unknown as {
      requestIdleCallback: (cb: IdleRequestCallback) => number;
    };
    w.requestIdleCallback = (cb) => {
      idleCallbacks.push(cb);
      return idleCallbacks.length;
    };

    renderLanding();
    expect(idleCallbacks).toHaveLength(0);
  });

  it("показывает две главные ссылки: 'Собрать свой тир-лист' и 'Узнать свой Книжный ДНК'", () => {
    renderLanding();

    const createLink = screen.getByRole("link", { name: /собрать свой тир-лист/i });
    const dnaLink = screen.getByRole("link", { name: /узнать свой книжный днк/i });

    expect(createLink).toHaveAttribute("href", "/tier-lists/new");
    expect(dnaLink).toHaveAttribute("href", "/reading-dna");
  });

  it("рендерит интерактивную HeroBoard с обложками книг", () => {
    renderLanding();

    expect(screen.getByText("Классика и не только")).toBeInTheDocument();
    expect(screen.getByText(/не согласны\? перетащите/i)).toBeInTheDocument();
    // Кириллические названия книг с обложками на доске
    expect(screen.getByAltText("Мастер и Маргарита")).toBeInTheDocument();
    expect(screen.getByAltText("Сто лет одиночества")).toBeInTheDocument();
  });

  it("видео-превью не тянут mp4 до появления в зоне видимости", async () => {
    const visibility = new Map<Element, (visible: boolean) => void>();
    class Observer extends IntersectionObserver {
      constructor(callback: IntersectionObserverCallback) {
        super(callback);
        this.observe = (target) => {
          visibility.set(target, (isIntersecting) => {
            callback([{ target, isIntersecting } as IntersectionObserverEntry], this);
          });
        };
      }
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    try {
      const { container } = renderLanding();
      await screen.findByText(/все экраны bookstrata — вживую/i);
      const videos = container.querySelectorAll("video");
      expect(videos).toHaveLength(3);
      videos.forEach((video) => {
        expect(video).not.toHaveAttribute("src");
        expect(video).toHaveAttribute("preload", "none");
        expect(video.getAttribute("poster")).toMatch(/\/screenshots\/.+-poster\.webp$/);
      });

      const video = videos[0];
      const play = vi.spyOn(video, "play").mockResolvedValue();
      const pause = vi.spyOn(video, "pause").mockImplementation(() => {});
      const setVisible = visibility.get(video)!;
      setVisible(true);
      expect(video.getAttribute("src")).toMatch(/editor-compressed\.mp4\?v=/);
      expect(play).toHaveBeenCalledOnce();
      setVisible(false);
      expect(pause).toHaveBeenCalledOnce();
      expect(videos[1]).not.toHaveAttribute("src");
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it("загружает миниатюры для всех обложек на доске", () => {
    const { container } = renderLanding();
    const covers = container.querySelectorAll(".lp-board img");

    expect(covers).toHaveLength(10);
    covers.forEach((cover) => {
      expect(cover).toHaveAttribute("src", expect.stringMatching(/^\/images\/books\/.+-200\.webp$/));
    });
  });

  it("использует те же миниатюры на стене и на доске, включая книги только из шаблонов", async () => {
    const { container } = renderLanding();
    await screen.findByText("Что собирают читатели");
    const wall = container.querySelectorAll<HTMLImageElement>(".lp-wcard__covers img");
    const sources = new Set(Array.from(wall, (image) => image.getAttribute("src")));
    expect(sources).toContain("/images/books/shadow-wind-200.webp");
    expect(sources).toContain("/images/books/ubit-peresmeshnika-200.webp");
    expect(sources).toContain("/images/books/bratya-karamazovy-200.webp");
    expect(sources).toContain(container.querySelector('.lp-board img[alt="Шантарам"]')?.getAttribute("src"));
    for (const src of sources) expect(src).toMatch(/^\/images\/books\/.+-200\.webp$/);
  });

  it.each(["/images/books/unknown.webp", "https://example.org/images/books/shantaram.webp", "/uploads/book.webp"])(
    "сохраняет URL обложки без известной миниатюры %s",
    (src) => {
      render(<BookCover title="Книга" src={src} />);
      expect(screen.getByAltText("Книга")).toHaveAttribute("src", src);
    },
  );

  it("предлагает уменьшенные изображения для карточки Книжного ДНК", async () => {
    const { container } = renderLanding();
    await screen.findByRole("slider", { name: "Градус снобизма" });

    const dna = container.querySelector("img.lp-door__shot");
    expect(dna).toHaveAttribute("srcset", expect.stringMatching(/dna-400\.webp(?:\?\S+)? 400w/));
    expect(dna).toHaveAttribute("sizes");
  });

  it("резервирует место для большого снимка Книжного ДНК и предлагает адаптивные размеры", async () => {
    renderLanding();
    const image = await screen.findByAltText("Книжный ДНК: читательский архетип и билет");
    expect(image).toHaveAttribute("width", "1600");
    expect(image).toHaveAttribute("height", "767");
    expect(image).toHaveAttribute("srcset", expect.stringMatching(/dna-640\.webp(?:\?\S+)? 640w/));
    expect(image).toHaveAttribute("sizes", expect.stringContaining("520px"));
  });

  it("тема по умолчанию — новогодняя, если пользователь ничего не выбирал", () => {
    const { container } = renderLanding();

    expect(container.querySelector(".lp-root")).toHaveAttribute("data-theme", "newyear");
  });

  it("переключатель тем содержит Бумагу, Ночь и Новый год, но не Библиотеку", () => {
    renderLanding();

    expect(screen.getByRole("button", { name: "Бумага" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ночь" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Новый год" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Библиотека" })).toBeNull();
  });

  it("«Градус снобизма» — перетягиваемая JellySlider-шкала из Книжного ДНК, Home уводит в «мягко»", async () => {
    renderLanding();

    const slider = await screen.findByRole("slider", { name: "Градус снобизма" });
    expect(slider).toHaveAttribute("aria-valuenow", "50");

    fireEvent.keyDown(slider, { key: "Home" });

    expect(await screen.findByText(/Отличная подборка! Может, разбавить классику/)).toBeInTheDocument();
  });

  it("ряд подборок виден даже при пустом списке API (нумерация рядов не съезжает)", async () => {
    vi.mocked(getFeaturedCollections).mockResolvedValueOnce([]);
    renderLanding();

    expect(await screen.findByText(/Редакционные подборки — от детективов до нон-фикшна/)).toBeInTheDocument();
  });

  it("передаёт переход из гостевой шапки волне, сохраняя адрес ссылки", () => {
    const start = vi.spyOn(wave, "startWave").mockReturnValue(true);
    try {
      renderLanding();
      const link = document.querySelector<HTMLAnchorElement>('header a[data-analytics="nav.landing.featured"]')!;
      expect(link.getAttribute("href")).toBe("/templates?section=public");
      fireEvent.click(link, { detail: 1, clientX: 100, clientY: 15 });
      expect(start.mock.calls[0][0]).toMatchObject({ clientX: 100, clientY: 15 });
      act(() => start.mock.calls[0][1]());
      expect(start).toHaveBeenCalledOnce();
    } finally {
      start.mockRestore();
    }
  });

  it("стена показывает реальные тир-листы и читательские билеты из API", async () => {
    renderLanding();

    // Тир-лист из getPublicTierLists (в бегущей строке карточки дублируются для бесшовности)
    expect((await screen.findAllByText("Лучшее прочитанное за год")).length).toBeGreaterThan(0);
    // Билет из getPublicReadingTickets
    expect((await screen.findAllByText("Архитектор смыслов")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("BS-1111-A").length).toBeGreaterThan(0);

    // Карточки скриншотов — настоящие ссылки на страницы, а не кнопки лайтбокса
    expect(screen.getByRole("link", { name: /главная/i })).toHaveAttribute("href", "/templates?section=public");
    expect(screen.getByRole("link", { name: /профиль/i })).toHaveAttribute("href", "/profile");
    expect(screen.getByRole("link", { name: /личная библиотека/i })).toHaveAttribute("href", "/search");
    expect(screen.getByRole("link", { name: /ии-рекомендации/i })).toHaveAttribute("href", "/what-to-read");

    // Ряд «Что почитать» присутствует на лендинге всегда (как в v3), даже без подборок в API
    expect(await screen.findByText(/Редакционные подборки — от детективов до нон-фикшна/)).toBeInTheDocument();

    // Секция «Что почитать»: кнопка ведёт в каталог подборок, а в футере есть пункт «Что почитать»
    expect(await screen.findByRole("link", { name: /смотреть все подборки/i })).toHaveAttribute("href", "/collections");
    expect(screen.getByRole("link", { name: /что почитать/i })).toHaveAttribute("href", "/what-to-read");
  });
});
