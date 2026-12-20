import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type {
  DnaArchetypeCatalogItem,
  ReadingDnaResponseData,
} from "@/lib/readingDnaApi";
import * as readingDnaApi from "@/lib/readingDnaApi";
import * as matchApi from "@/lib/matchApi";
import { TicketLabSection } from "./TicketLabSection";

vi.mock("@/lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));
vi.mock("@/lib/analyticsQueue", () => ({ apiTrackEvent: vi.fn() }));
vi.mock("@/lib/matchApi", () => ({
  getMatchedBooks: vi.fn(),
  matchedBooksKey: (...args: unknown[]) => ["bm", ...args],
}));
vi.mock("@/lib/readingDnaApi", async () => {
  const actual = await vi.importActual<typeof import("@/lib/readingDnaApi")>(
    "@/lib/readingDnaApi"
  );
  return {
    ...actual,
    getTicketDuels: vi.fn(),
    getReadingTwins: vi.fn(),
  };
});

const archetype: DnaArchetypeCatalogItem = {
  id: "archivist",
  number: 3,
  caste: {
    id: "mind",
    name: "Орден Мысли",
    sealColor: "#8a5717",
    badgeClass: "",
  },
  rarity: 64,
  names: {
    dark: "Архивариус",
    craft: "Хранитель страниц",
  },
  description: "Собирает смыслы между строк.",
  quote: "Книги помнят всё.",
  specialSign: "Заметки на полях",
  axisRanges: {
    storyFocus: { min: 0, max: 100 },
    emotionalWeight: { min: 0, max: 100 },
    pace: { min: 0, max: 100 },
    darkness: { min: 0, max: 100 },
    scope: { min: 0, max: 100 },
    complexity: { min: 0, max: 100 },
  },
};

const axes = {
  storyFocus: 71,
  emotionalWeight: 62,
  pace: 53,
  darkness: 44,
  scope: 38,
  complexity: 29,
};

const baseTicket: ReadingDnaResponseData = {
  id: 1,
  ticketNumber: "BS-04821",
  archetype: "archivist",
  archetypeName: "Архивариус",
  theme: "dark",
  axes,
  favoriteBooks: [],
  kryptoniteBook: { title: "Атлант расправил плечи", author: "Айн Рэнд" },
  likedGenres: [],
  dislikedGenres: [],
  favoriteAuthors: [],
  viewsCount: 0,
  shareCount: 0,
  duelsCount: 0,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const pendingDailyState: import("@/lib/readingDnaApi").DailyStateData = {
  status: "pending",
  question: {
    templateId: "half-page-sentence",
    text: "Предложение на полстраницы. Перечитали трижды, чтобы понять.",
    options: [
      { label: "Кайф. Ради такого и читаю" },
      { label: "Пробиваюсь через силу. Не моё" },
    ],
  },
  adjustment: {},
};

function renderLab(
  overrides: Partial<React.ComponentProps<typeof TicketLabSection>> = {}
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TicketLabSection
          ticket={baseTicket}
          axes={axes}
          archetypes={[archetype]}
          theme="dark"
          onDailyAnswer={vi.fn()}
          onDailyReplace={vi.fn()}
          isOwnerSealedTicketView={false}
          onOpenBukstrazh={vi.fn()}
          onCopyChallengeLink={vi.fn()}
          {...overrides}
        />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("TicketLabSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(matchApi.getMatchedBooks).mockResolvedValue([]);
    vi.mocked(readingDnaApi.getTicketDuels).mockResolvedValue({
      totalDuels: 0,
      bestMatch: null,
      mainAntagonist: null,
      recentDuels: [],
    });
    vi.mocked(readingDnaApi.getReadingTwins).mockResolvedValue({ twins: [] });
  });

  it("панели подрежимов остаются смонтированными при переключении (без ремаунта)", async () => {
    renderLab();
    const pulsePanel = document.getElementById("ticket-lab-panel-pulse");
    expect(pulsePanel).not.toBeNull();
    expect(pulsePanel?.hasAttribute("hidden")).toBe(false);

    fireEvent.click(screen.getByRole("tab", { name: /Дуэли и близнецы/i }));

    // Панель «Пульс» не размонтировалась, а скрыта — состояние и аналитика не сбрасываются
    expect(document.getElementById("ticket-lab-panel-pulse")).not.toBeNull();
    expect(document.getElementById("ticket-lab-panel-pulse")?.hasAttribute("hidden")).toBe(true);
    const socialPanel = document.getElementById("ticket-lab-panel-social");
    expect(socialPanel?.hasAttribute("hidden")).toBe(false);
    expect(await screen.findByText(/Дуэлей пока нет/i)).toBeInTheDocument();
  });

  it("по умолчанию открывает вкладку «Пульс и подбор» и показывает карточку подбора и Букстража", async () => {
    renderLab();

    const tablist = screen.getByRole("tablist");
    const pulseTab = within(tablist).getByRole("tab", {
      name: "Пульс и подбор",
    });
    const socialTab = within(tablist).getByRole("tab", {
      name: "Дуэли и близнецы",
    });
    const anatomyTab = within(tablist).getByRole("tab", {
      name: "Эволюция и анатомия",
    });

    expect(pulseTab).toHaveAttribute("aria-selected", "true");
    expect(socialTab).toHaveAttribute("aria-selected", "false");
    expect(anatomyTab).toHaveAttribute("aria-selected", "false");

    expect(
      await screen.findByText("3 книги под ваше настроение")
    ).toBeInTheDocument();
    expect(screen.getByText(/Букстраж · Диалог о вашем ДНК/)).toBeInTheDocument();
    // Без owner-режима Срез дня не рендерится
    expect(screen.queryByText(/Срез дня/)).not.toBeInTheDocument();
  });

  it("переключает табы по клику: «Дуэли и близнецы» рендерит раздел дуэлей и обновляет aria-selected", async () => {
    renderLab();

    const socialTab = screen.getByRole("tab", { name: "Дуэли и близнецы" });
    fireEvent.click(socialTab);

    expect(socialTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("tab", { name: "Пульс и подбор" })
    ).toHaveAttribute("aria-selected", "false");

    expect(
      await screen.findByRole("heading", { name: "Дуэли" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Книжные близнецы" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("3 книги под ваше настроение").closest("[hidden]")
    ).not.toBeNull();
  });

  it("переключает на вкладку «Эволюция и анатомия» и рендерит AnatomyTab", () => {
    renderLab();

    fireEvent.click(
      screen.getByRole("tab", { name: "Эволюция и анатомия" })
    );

    expect(
      screen.getByRole("tab", { name: "Эволюция и анатомия" })
    ).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Эволюция ДНК за месяц")).toBeInTheDocument();
    expect(screen.getByText("Анатомия билета")).toBeInTheDocument();
    expect(
      screen.getByText("3 книги под ваше настроение").closest("[hidden]")
    ).not.toBeNull();
  });

  it("поддерживает переключение табов клавиатурой (стрелки)", () => {
    renderLab();

    const pulseTab = screen.getByRole("tab", { name: "Пульс и подбор" });
    pulseTab.focus();
    fireEvent.keyDown(pulseTab, { key: "ArrowRight" });

    const socialTab = screen.getByRole("tab", { name: "Дуэли и близнецы" });
    expect(socialTab).toHaveAttribute("aria-selected", "true");
    expect(socialTab).toHaveFocus();
  });

  it("клик чипса «В дорогу» делает его активным и применяет режим к Book Match", async () => {
    renderLab();

    const chips = screen.getByRole("group", { name: "Настроение подборки" });
    const epicChip = within(chips).getByRole("button", { name: "Для эпики" });
    const roadChip = within(chips).getByRole("button", { name: "В дорогу" });
    const resetChip = within(chips).getByRole("button", {
      name: "Перезагрузка",
    });

    expect(epicChip).toHaveAttribute("aria-pressed", "true");
    expect(roadChip).toHaveAttribute("aria-pressed", "false");
    expect(resetChip).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(roadChip);

    expect(roadChip).toHaveAttribute("aria-pressed", "true");
    expect(epicChip).toHaveAttribute("aria-pressed", "false");
    expect(
      await screen.findByText(/Book Match · Режим: В дорогу/)
    ).toBeInTheDocument();
  });

  it("чипсы настроения видны и на других вкладках", () => {
    renderLab();

    fireEvent.click(
      screen.getByRole("tab", { name: "Эволюция и анатомия" })
    );

    expect(screen.getByRole("button", { name: "Для эпики" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "В дорогу" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Перезагрузка" })
    ).toBeInTheDocument();
  });

  it("показывает DailyDnaCard владельцу запечатанного билета при наличии dailyState", () => {
    const onDailyAnswer = vi.fn();
    renderLab({
      dailyState: pendingDailyState,
      isOwnerSealedTicketView: true,
      onDailyAnswer,
    });

    expect(
      screen.getByText(/Предложение на полстраницы\. Перечитали трижды/)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Кайф. Ради такого и читаю" })
    );
    expect(onDailyAnswer).toHaveBeenCalledWith("half-page-sentence", 0);
  });

  it("не показывает DailyDnaCard, если билет не в owner-sealed режиме", () => {
    renderLab({
      dailyState: pendingDailyState,
      isOwnerSealedTicketView: false,
    });

    expect(
      screen.queryByText(/Предложение на полстраницы/)
    ).not.toBeInTheDocument();
  });
});
