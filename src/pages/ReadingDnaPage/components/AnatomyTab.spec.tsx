import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { DnaArchetypeCatalogItem, ReadingDnaResponseData } from "@/lib/readingDnaApi";
import { AnatomyTab } from "./AnatomyTab";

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

const baseTicket: ReadingDnaResponseData = {
  id: 1,
  ticketNumber: "BS-04821",
  archetype: "archivist",
  archetypeName: "Архивариус",
  theme: "dark",
  axes: {
    storyFocus: 71,
    emotionalWeight: 62,
    pace: 53,
    darkness: 44,
    scope: 38,
    complexity: 29,
  },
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

function renderAnatomy(overrides: Partial<React.ComponentProps<typeof AnatomyTab>> = {}) {
  return render(
    <AnatomyTab
      ticket={baseTicket}
      rarityPercent={null}
      archetypes={[archetype]}
      theme="dark"
      {...overrides}
    />
  );
}

describe("AnatomyTab", () => {
  it("renders the monthly evolution placeholder with a «Скоро» badge", () => {
    renderAnatomy();

    expect(screen.getByText("Эволюция ДНК за месяц")).toBeInTheDocument();
    expect(screen.getByText("Скоро")).toBeInTheDocument();
  });

  it("renders the anatomy block with four interactive chips", () => {
    renderAnatomy();

    expect(screen.getByText("Анатомия билета")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "№ BS-04821" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Сургучная печать" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Криптонит" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "6-осевой радар" })).toBeInTheDocument();
  });

  it("shows the ticket number detail by default: number, digit sum, order and location", () => {
    renderAnatomy();

    expect(screen.getByText("Номер билета")).toBeInTheDocument();
    expect(screen.getByText("BS-04821")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByText("Орден Мысли")).toBeInTheDocument();
    expect(screen.getByText("Где на билете")).toBeInTheDocument();
  });

  it("copies the ticket number via the button when handler is passed", () => {
    const onCopy = vi.fn();
    renderAnatomy({ onCopyTicketNumber: onCopy });

    fireEvent.click(screen.getByRole("button", { name: /Скопировать номер/ }));
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("hides the copy button when no copy handler is passed", () => {
    renderAnatomy();
    expect(screen.queryByRole("button", { name: /Скопировать номер/ })).not.toBeInTheDocument();
  });

  it("switches to seal details with order/archetype and rarity", () => {
    renderAnatomy();

    fireEvent.click(screen.getByRole("button", { name: "Сургучная печать" }));

    expect(screen.getByText("Архивариус")).toBeInTheDocument();
    expect(screen.getByText("Орден Мысли")).toBeInTheDocument();
    expect(screen.getByText("64%")).toBeInTheDocument();
    expect(screen.getByText("Где на билете")).toBeInTheDocument();
  });

  it("prefers rarityPercent over archetype rarity", () => {
    renderAnatomy({ rarityPercent: 12.5 });

    fireEvent.click(screen.getByRole("button", { name: "Сургучная печать" }));

    expect(screen.getByText("12.5%")).toBeInTheDocument();
  });

  it("switches to kryptonite details with book title", () => {
    renderAnatomy();

    fireEvent.click(screen.getByRole("button", { name: "Криптонит" }));

    expect(screen.getByText("Атлант расправил плечи")).toBeInTheDocument();
    expect(screen.getByText("Где на билете")).toBeInTheDocument();
  });

  it("shows a fallback when kryptonite book is missing", () => {
    renderAnatomy({ ticket: { ...baseTicket, kryptoniteBook: null } });

    fireEvent.click(screen.getByRole("button", { name: "Криптонит" }));

    expect(screen.getByText(/Криптонит не определён/i)).toBeInTheDocument();
  });

  it("switches to radar details with six axes and values from ticket", () => {
    renderAnatomy();

    fireEvent.click(screen.getByRole("button", { name: "6-осевой радар" }));

    expect(screen.getByText("Рефлексия")).toBeInTheDocument();
    expect(screen.getByText("Тяжесть")).toBeInTheDocument();
    expect(screen.getByText("Погружение")).toBeInTheDocument();
    expect(screen.getByText("Мрачность")).toBeInTheDocument();
    expect(screen.getByText("Эпика")).toBeInTheDocument();
    expect(screen.getByText("Глубина")).toBeInTheDocument();
    expect(screen.getByText("71")).toBeInTheDocument();
    expect(screen.getByText("29")).toBeInTheDocument();
    expect(screen.getByText("Где на билете")).toBeInTheDocument();
  });
});
