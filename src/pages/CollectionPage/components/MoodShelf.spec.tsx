import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MoodShelf } from "./MoodShelf";
import type { Book } from "@/types";

const books: Book[] = [
  {
    id: "1",
    title: "Рождественская песнь в прозе",
    author: "Чарльз Диккенс",
    coverImageUrl: "/img/dickens.webp",
    slug: "rozhdestvenskaya-pesn-v-proze-charlz-dikkens",
    rating: 9.2,
  },
  {
    id: "2",
    title: "Медведь и соловей",
    author: "Кэтрин Арден",
    coverImageUrl: "/img/arden.webp",
    slug: "medved-i-solovey-ketrin-arden",
    rating: 8.2,
  },
  {
    id: "3",
    title: "Новый год с Асей Лавринович",
    author: "Ася Лавринович",
    coverImageUrl: "/img/lavrinovich.webp",
    slug: "novyy-god-s-asey-lavrinovich",
    rating: 8.6,
  },
];

function renderShelf(overrides: Partial<React.ComponentProps<typeof MoodShelf>> = {}) {
  const props = {
    books,
    mood: "all" as const,
    onMoodChange: vi.fn(),
    savedSlugs: new Set<string>(),
    onSelectBook: vi.fn(),
    onAskStrazh: vi.fn(),
    ...overrides,
  };
  render(<MoodShelf {...props} />);
  return props;
}

describe("MoodShelf", () => {
  it("рендерит книги в переданном порядке с номерами", () => {
    renderShelf();
    const buttons = screen.getAllByRole("button", { name: /Рождественская|Медведь|Новый год/ });
    expect(buttons.map((b) => b.getAttribute("data-book-slug"))).toEqual([
      "rozhdestvenskaya-pesn-v-proze-charlz-dikkens",
      "medved-i-solovey-ketrin-arden",
      "novyy-god-s-asey-lavrinovich",
    ]);
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("03")).toBeInTheDocument();
  });

  it("выбор настроения затемняет неподходящие книги, а не удаляет их", () => {
    renderShelf({ mood: "cozy" });
    const dickens = screen.getByRole("button", { name: /Рождественская песнь/ });
    const lavrinovich = screen.getByRole("button", { name: /Новый год с Асей/ });
    expect(dickens.className).toContain("opacity-20");
    expect(lavrinovich.className).not.toContain("opacity-20");
  });

  it("клик по чипу настроения вызывает onMoodChange", () => {
    const props = renderShelf();
    fireEvent.click(screen.getByRole("button", { name: /Уютно/ }));
    expect(props.onMoodChange).toHaveBeenCalledWith("cozy");
    fireEvent.click(screen.getByRole("button", { name: "Все" }));
    expect(props.onMoodChange).toHaveBeenCalledWith("all");
  });

  it("отмеченная книга показывает галочку", () => {
    renderShelf({
      savedSlugs: new Set(["medved-i-solovey-ketrin-arden"]),
    });
    const arden = screen.getByRole("button", { name: /Медведь и соловей/ });
    expect(arden.textContent).toContain("✓");
    const dickens = screen.getByRole("button", { name: /Рождественская песнь/ });
    expect(dickens.textContent).not.toContain("✓");
  });

  it("над полкой висит гирлянда с лампочками", () => {
    const { container } = render(
      <MoodShelf
        books={books}
        mood="all"
        onMoodChange={vi.fn()}
        savedSlugs={new Set()}
        onSelectBook={vi.fn()}
        onAskStrazh={vi.fn()}
      />,
    );
    const garland = container.querySelector('[data-testid="mood-garland"]');
    expect(garland).toBeTruthy();
    expect(garland?.querySelectorAll("circle").length).toBeGreaterThan(10);
  });

  it("клик по книге вызывает onSelectBook, чип Букстража — onAskStrazh", () => {
    const props = renderShelf();
    fireEvent.click(screen.getByRole("button", { name: /Медведь и соловей/ }));
    expect(props.onSelectBook).toHaveBeenCalledWith(books[1]);

    fireEvent.click(screen.getByRole("button", { name: "что-то короткое" }));
    expect(props.onAskStrazh).toHaveBeenCalledWith(
      expect.objectContaining({ key: "short" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "хочу волшебства" }));
    expect(props.onAskStrazh).toHaveBeenCalledWith(
      expect.objectContaining({ key: "magic" }),
    );
  });
});
