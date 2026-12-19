import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render as rtlRender, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Footer } from "./Footer";
import { getDonors } from "@/lib/donorsApi";
import { getCollections } from "@/lib/collectionsApi";
import type { CollectionItem } from "@/types/collection";

vi.mock("@/lib/donorsApi", () => ({
  getDonors: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/collectionsApi", () => ({
  getCollections: vi.fn(),
}));

const mockedGetDonors = vi.mocked(getDonors);
const mockedGetCollections = vi.mocked(getCollections);

const TEST_CARD_NUMBER = "0000 0000 0000 0000";
let originalCardNumber: string | undefined;

const mockCollection = (overrides: Partial<CollectionItem>): CollectionItem =>
  ({
    id: 1,
    slug: "scifi",
    title: "Фантастика",
    type: "curated",
    excerpt: "Космос и будущее",
    isFeatured: false,
    coverImageUrl: "",
    tags: [],
    isPublished: true,
    order: 0,
    createdAt: "",
    updatedAt: "",
    ...overrides,
  }) as CollectionItem;

function renderFooter(
  props: { variant?: "default" | "landing" } = {},
  initialPath = "/",
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  return rtlRender(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Footer {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedGetDonors.mockResolvedValue([]);
  mockedGetCollections.mockResolvedValue([]);
  originalCardNumber = import.meta.env.VITE_DONATE_CARD_NUMBER;
  (import.meta.env as Record<string, unknown>).VITE_DONATE_CARD_NUMBER = TEST_CARD_NUMBER;

  class MockIntersectionObserver {
    callback: IntersectionObserverCallback;
    constructor(cb: IntersectionObserverCallback) {
      this.callback = cb;
    }
    observe() {
      this.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
});

afterEach(() => {
  if (originalCardNumber !== undefined) {
    (import.meta.env as Record<string, unknown>).VITE_DONATE_CARD_NUMBER = originalCardNumber;
  } else {
    delete (import.meta.env as Record<string, unknown>).VITE_DONATE_CARD_NUMBER;
  }
});

describe("Footer", () => {
  it("показывает всегда видимый ряд наших соцсетей и почту", () => {
    renderFooter();

    const telegram = screen.getByRole("link", { name: "Telegram" });
    expect(telegram).toHaveAttribute("href", "https://t.me/bookstrata");
    expect(telegram).toHaveAttribute("target", "_blank");
    expect(telegram).toHaveAttribute("rel", "noopener noreferrer");

    expect(screen.getByRole("link", { name: "ВКонтакте" })).toHaveAttribute(
      "href",
      "https://vk.ru/club237287277",
    );
    expect(screen.getByRole("link", { name: "YouTube" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/@bookstrata",
    );
    expect(screen.getByRole("link", { name: "Почта" })).toHaveAttribute(
      "href",
      "mailto:bookstrata@mail.ru",
    );
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/PlagiatXXX",
    );
  });

  it("по умолчанию открыта вкладка «Навигация» с основными ссылками и аналитикой", () => {
    renderFooter();

    const navTab = screen.getByRole("tab", { name: /Навигация/i });
    expect(navTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Подборки/i })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    const homeLink = screen.getByRole("link", { name: /Главная/i });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveAttribute("data-analytics", "nav.footer.home");

    expect(screen.getByRole("link", { name: /Все авторы/i })).toHaveAttribute(
      "href",
      "/authors",
    );
    expect(screen.getByRole("link", { name: /Циклы книг/i })).toHaveAttribute(
      "href",
      "/series",
    );
  });

  it("все три панели табов присутствуют в DOM, переключение меняет hidden и aria-selected", async () => {
    mockedGetCollections.mockResolvedValue([mockCollection({})]);
    renderFooter();

    const navPanel = document.getElementById("footer-panel-nav");
    const collectionsPanel = document.getElementById("footer-panel-collections");
    const aboutPanel = document.getElementById("footer-panel-about");
    expect(navPanel).not.toBeNull();
    expect(collectionsPanel).not.toBeNull();
    expect(aboutPanel).not.toBeNull();
    expect(navPanel).not.toHaveAttribute("hidden");
    expect(collectionsPanel).toHaveAttribute("hidden");
    expect(aboutPanel).toHaveAttribute("hidden");

    const collectionsTab = screen.getByRole("tab", { name: /Подборки/i });
    fireEvent.click(collectionsTab);

    expect(collectionsTab).toHaveAttribute("aria-selected", "true");
    expect(collectionsPanel).not.toHaveAttribute("hidden");
    expect(navPanel).toHaveAttribute("hidden");

    await waitFor(() => {
      expect(
        within(collectionsPanel as HTMLElement).getByRole("link", { name: "Фантастика" }),
      ).toHaveAttribute("href", "/collections/scifi");
    });
  });

  it("поддерживает переключение вкладок с клавиатуры", () => {
    renderFooter();

    const navTab = screen.getByRole("tab", { name: /Навигация/i });
    fireEvent.keyDown(navTab, { key: "ArrowRight" });

    expect(screen.getByRole("tab", { name: /Подборки/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(screen.getByRole("tab", { name: /Подборки/i }), { key: "End" });
    expect(screen.getByRole("tab", { name: /О проекте/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("содержит ссылку на /pricing в панели «О проекте»", () => {
    renderFooter();

    fireEvent.click(screen.getByRole("tab", { name: /О проекте/i }));

    const link = screen.getByRole("link", { name: /Поддержать проект/i });
    expect(link).toHaveAttribute("href", "/pricing");
  });

  it("запрашивает подборки для ссылок футера при появлении в области видимости", async () => {
    mockedGetCollections.mockResolvedValue([
      mockCollection({ id: 1, slug: "scifi", title: "Фантастика" }),
    ]);

    renderFooter();

    await waitFor(() => {
      expect(mockedGetCollections).toHaveBeenCalled();
    });
  });

  it("виджет «Случайная идея» показывает реальную подборку со ссылкой и переключается кнопкой", async () => {
    mockedGetCollections.mockResolvedValue([
      mockCollection({ id: 1, slug: "scifi", title: "Фантастика", excerpt: "Космос и будущее" }),
      mockCollection({ id: 2, slug: "cozy", title: "Уютные книги", excerpt: "Тёплое чтение" }),
    ]);

    renderFooter();

    const widget = await screen.findByTestId("random-pick");
    expect(widget).toBeInTheDocument();

    const firstLink = screen.getByRole("link", { name: "Фантастика" });
    expect(firstLink).toHaveAttribute("href", "/collections/scifi");

    fireEvent.click(screen.getByRole("button", { name: /Показать другую подборку/i }));

    const secondLink = screen.getByRole("link", { name: "Уютные книги" });
    expect(secondLink).toHaveAttribute("href", "/collections/cozy");
  });

  it("не показывает виджет «Случайная идея», если подборок нет", async () => {
    mockedGetCollections.mockResolvedValue([]);
    renderFooter();

    await waitFor(() => {
      expect(mockedGetCollections).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("random-pick")).not.toBeInTheDocument();
  });

  it("подпись «Меценаты проекта:» стоит слева от бегущей строки донаторов, дубликат скрыт от скринридеров", async () => {
    mockedGetDonors.mockResolvedValue([{ id: 1, name: "Аноним" }]);

    renderFooter();

    const label = await screen.findByText("Меценаты проекта:");
    expect(label).toBeInTheDocument();
    expect(screen.getAllByText(/Аноним/).length).toBeGreaterThanOrEqual(1);

    const marquee = screen.getByTestId("donor-marquee");
    expect(marquee).toContainElement(label);
    expect(marquee.querySelectorAll("[aria-hidden='true']").length).toBeGreaterThanOrEqual(1);
  });

  it("показывает донатеров, даже если в кэше уже лежат объекты донатеров из админки", async () => {
    mockedGetDonors.mockResolvedValue([{ id: 1, name: "Аноним" }]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(["donors"], [{ id: 1, name: "Аноним" }]);

    renderFooter({}, "/", queryClient);

    const marquee = await screen.findByTestId("donor-marquee");
    expect(marquee).toContainElement(screen.getByText("Меценаты проекта:"));
    expect(screen.getAllByText(/Аноним/).length).toBeGreaterThanOrEqual(1);
  });

  it("без донаторов ни строки, ни подписи нет", async () => {
    mockedGetDonors.mockResolvedValue([]);

    renderFooter();

    await waitFor(() => {
      expect(screen.queryByText("Меценаты проекта:")).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId("donor-marquee")).not.toBeInTheDocument();
  });

  it("содержит ссылку на страницу для правообладателей /copyright", () => {
    renderFooter();

    const copyrightLinks = screen.getAllByRole("link", { name: /Правообладателям/i });
    expect(copyrightLinks.length).toBeGreaterThanOrEqual(1);
    expect(copyrightLinks[0]).toHaveAttribute("href", "/copyright");
  });

  it("содержит сквозной дисклеймер со ст. 1274 ГК РФ и ссылкой на /copyright", () => {
    renderFooter();

    expect(
      screen.getByText(/Все права на представленные на сайте изображения обложек/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Информация для правообладателей/i }),
    ).toHaveAttribute("href", "/copyright");
  });

  it("содержит ссылку на почту bookstrata@mail.ru", () => {
    renderFooter();

    const mailLink = screen.getByRole("link", { name: /Почта/i });
    expect(mailLink).toHaveAttribute("href", "mailto:bookstrata@mail.ru");
  });

  it("по умолчанию меню доната не отрисовывается в DOM (номер карты изолирован от поисковиков)", () => {
    renderFooter();

    expect(document.getElementById("donate-menu")).toBeNull();
    expect(screen.queryByText(TEST_CARD_NUMBER)).not.toBeInTheDocument();
  });

  it("при клике на кнопку «Угостить автора кофе» меню доната монтируется в DOM", () => {
    renderFooter();

    const donateButton = screen.getByRole("button", { name: /Угостить автора кофе/i });
    expect(document.getElementById("donate-menu")).toBeNull();

    fireEvent.click(donateButton);

    expect(document.getElementById("donate-menu")).not.toBeNull();
    expect(screen.getByText(TEST_CARD_NUMBER)).toBeInTheDocument();
  });

  it("блок доната содержит data-nosnippet для защиты сниппетов поисковых систем", () => {
    renderFooter();

    const donateContainer = document.querySelector("[data-nosnippet]");
    expect(donateContainer).not.toBeNull();
  });

  it("если VITE_DONATE_CARD_NUMBER не задан — кнопка доната не рендерится", () => {
    delete (import.meta.env as Record<string, unknown>).VITE_DONATE_CARD_NUMBER;

    renderFooter();

    expect(
      screen.queryByRole("button", { name: /Угостить автора кофе/i }),
    ).not.toBeInTheDocument();
  });

  it("для landing-варианта показывает ссылки лендинга и скролл-кнопки", () => {
    renderFooter({ variant: "landing" });

    expect(screen.getByRole("button", { name: /Возможности/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Подборки/i })).toHaveAttribute(
      "href",
      "/collections",
    );

    fireEvent.click(screen.getByRole("tab", { name: /О проекте/i }));
    expect(screen.getByRole("link", { name: /Вопросы и ответы/i })).toHaveAttribute(
      "href",
      "/faq",
    );
  });

  it("скрывается на страницах /admin и /profile", () => {
    const { unmount } = renderFooter({}, "/admin");
    expect(screen.queryByRole("tab", { name: /Навигация/i })).not.toBeInTheDocument();
    unmount();

    renderFooter({}, "/profile");
    expect(screen.queryByRole("tab", { name: /Навигация/i })).not.toBeInTheDocument();
  });
});
