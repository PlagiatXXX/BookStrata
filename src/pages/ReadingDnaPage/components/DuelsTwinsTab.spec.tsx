import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DuelsTwinsTab } from "./DuelsTwinsTab";
import * as readingDnaApi from "@/lib/readingDnaApi";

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

const duelsSummary: readingDnaApi.ReadingDnaDuelsSummaryData = {
  totalDuels: 2,
  bestMatch: null,
  mainAntagonist: null,
  recentDuels: [
    {
      id: 1,
      direction: "incoming",
      opponentName: "Иван",
      opponentTicketNumber: "BS-1111-A",
      opponentArchetypeName: "Искатель истин",
      compatibility: 84,
      verdict: "Сильная пара",
      kryptoniteConflict: false,
      createdAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: 2,
      direction: "outgoing",
      opponentName: "Мария",
      opponentTicketNumber: "BS-2222-B",
      opponentArchetypeName: "Ночной страж",
      compatibility: 61,
      verdict: "Спорный союз",
      kryptoniteConflict: true,
      createdAt: "2026-12-10T10:00:00.000Z",
    },
  ],
};

const twin: readingDnaApi.ReadingDnaTwinData = {
  id: 2,
  ticketNumber: "BS-3190-M",
  customName: "Маша",
  archetype: "truth-seeker",
  archetypeName: "Искатель истин",
  theme: "craft",
  axes: {
    storyFocus: 70,
    emotionalWeight: 75,
    pace: 60,
    darkness: 50,
    scope: 80,
    complexity: 85,
  },
  favoriteBooks: [],
  likedGenres: [],
  dislikedGenres: [],
  favoriteAuthors: [],
  viewsCount: 1,
  shareCount: 0,
  duelsCount: 0,
  createdAt: "2026-11-21T10:00:00.000Z",
  similarity: 91,
  user: {
    id: 42,
    username: "masha_reads",
    avatarUrl: null,
  },
};

function renderTab(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

describe("DuelsTwinsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(readingDnaApi.getTicketDuels).mockResolvedValue(duelsSummary);
    vi.mocked(readingDnaApi.getReadingTwins).mockResolvedValue({ twins: [twin] });
  });

  it("рендерит строки дуэлей и переключает детали по клику", async () => {
    renderTab(
      <DuelsTwinsTab
        ticketNumber="BS-7492-A"
        theme="dark"
        onCopyChallengeLink={vi.fn()}
      />
    );

    const rows = await screen.findAllByRole("button", { name: /Иван/ });
    expect(rows.length).toBeGreaterThan(0);
    expect(screen.getByText("Мария")).toBeInTheDocument();

    const detail = screen.getByRole("region", { name: /Детали дуэли/i });
    expect(within(detail).getByText("Иван")).toBeInTheDocument();

    const mariaRow = screen.getByRole("button", { name: /Мария/ });
    fireEvent.click(mariaRow);

    expect(within(detail).getByText("Мария")).toBeInTheDocument();
    expect(within(detail).getByText(/#BS-2222-B/)).toBeInTheDocument();
    expect(within(detail).getByText(/Ночной страж/)).toBeInTheDocument();
    expect(within(detail).getByText(/Спорный союз/)).toBeInTheDocument();
    expect(within(detail).getByText(/61%/)).toBeInTheDocument();
  });

  it("вызывает onCopyChallengeLink и меняет подпись кнопки реванша", async () => {
    const onCopyChallengeLink = vi.fn().mockResolvedValue(undefined);
    renderTab(
      <DuelsTwinsTab
        ticketNumber="BS-7492-A"
        theme="dark"
        onCopyChallengeLink={onCopyChallengeLink}
      />
    );

    const rematch = await screen.findByRole("button", {
      name: /Вызвать на реванш/i,
    });
    fireEvent.click(rematch);

    expect(onCopyChallengeLink).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("button", { name: /Вызов отправлен/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Мария/ }));
    expect(
      screen.getByRole("button", { name: /Вызвать на реванш/i })
    ).toBeInTheDocument();
  });

  it("показывает «Вызов отправлен», когда onCopyChallengeLink возвращает true", async () => {
    const onCopyChallengeLink = vi.fn().mockResolvedValue(true);
    renderTab(
      <DuelsTwinsTab
        ticketNumber="BS-7492-A"
        theme="dark"
        onCopyChallengeLink={onCopyChallengeLink}
      />
    );

    const rematch = await screen.findByRole("button", {
      name: /Вызвать на реванш/i,
    });
    fireEvent.click(rematch);

    expect(onCopyChallengeLink).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByRole("button", { name: /Вызов отправлен/i })
    ).toBeInTheDocument();
  });

  it("не показывает «Вызов отправлен», когда onCopyChallengeLink возвращает false", async () => {
    const onCopyChallengeLink = vi.fn().mockResolvedValue(false);
    renderTab(
      <DuelsTwinsTab
        ticketNumber="BS-7492-A"
        theme="dark"
        onCopyChallengeLink={onCopyChallengeLink}
      />
    );

    const rematch = await screen.findByRole("button", {
      name: /Вызвать на реванш/i,
    });
    fireEvent.click(rematch);

    await waitFor(() => expect(onCopyChallengeLink).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /Вызов отправлен/i })
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /Вызвать на реванш/i })
    ).toBeInTheDocument();
  });

  it("сбрасывает выбранную дуэль и статус отправки при смене ticketNumber", async () => {
    const onCopyChallengeLink = vi.fn().mockResolvedValue(true);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <DuelsTwinsTab
          ticketNumber="BS-7492-A"
          theme="dark"
          onCopyChallengeLink={onCopyChallengeLink}
        />
      </QueryClientProvider>
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /Вызвать на реванш/i })
    );
    expect(
      await screen.findByRole("button", { name: /Вызов отправлен/i })
    ).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={client}>
        <DuelsTwinsTab
          ticketNumber="BS-7492-B"
          theme="dark"
          onCopyChallengeLink={onCopyChallengeLink}
        />
      </QueryClientProvider>
    );

    expect(
      await screen.findByRole("button", { name: /Вызвать на реванш/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Вызов отправлен/i })
    ).not.toBeInTheDocument();
  });

  it("показывает близнеца с заблокированными кнопками и бейджем «Скоро»", async () => {
    renderTab(
      <DuelsTwinsTab
        ticketNumber="BS-7492-A"
        theme="dark"
        onCopyChallengeLink={vi.fn()}
      />
    );

    expect(await screen.findByText("Маша")).toBeInTheDocument();
    expect(screen.getByText(/masha_reads/)).toBeInTheDocument();
    expect(screen.getByText(/#BS-3190-M/)).toBeInTheDocument();
    expect(screen.getAllByText(/91%/).length).toBeGreaterThan(0);

    const circleButton = screen.getByRole("button", {
      name: /В круг чтения/i,
    });
    const compareButton = screen.getByRole("button", {
      name: /Сравнить полки/i,
    });
    expect(circleButton).toBeDisabled();
    expect(compareButton).toBeDisabled();
    expect(screen.getAllByText("Скоро").length).toBeGreaterThanOrEqual(2);
  });
});
