// src/pages/BookPage/BookEdition.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookEdition } from "./BookEdition";
import type { BookPageData } from "@/lib/bookApi";

type Info = NonNullable<BookPageData["book"]["editorialInfo"]>;

const info = (over: Partial<Info> = {}): Info => ({
  authorNames: ["Автор"],
  originalTitle: "Voracious",
  unofficialTitle: true,
  alternateTitles: [],
  serialYears: null,
  firstVolumeYear: 2023,
  seriesName: "Цикл",
  seriesType: "Трилогия",
  originalSeriesName: null,
  contents: [],
  anonymous: false,
  edition: { year: 2023, publisher: "ebook", translators: [], illustrators: [], compilers: [] },
  ...over,
});

describe("BookEdition", () => {
  it("оставляет год без издателя, если в шапке нет года, а в издательстве указан формат", () => {
    render(<BookEdition info={info()} publishedYear={null} />);
    expect(screen.queryByText(/Издательство: ebook/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Первое отдельное издание/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Тип произведения/)).not.toBeInTheDocument();
    expect(screen.getByText(/Год издания: 2023/)).toBeInTheDocument();
  });

  it.each([" PRINT ", "Электронная   книга", " E-Book ", "бумажная", "Audio", "Аудиокнига"])(
    "скрывает пустую справку, если в издательстве записан формат %s",
    publisher => {
      render(<BookEdition info={info({ firstVolumeYear: null, edition: { publisher } })} publishedYear={null} />);
      expect(screen.queryByText("Об издании")).not.toBeInTheDocument();
    },
  );

  it("показывает год конкретного издания рядом с издателем, а перевод — отдельно", () => {
    const edition = { publisher: " АСТ ", year: 2022, translators: ["Анна Ли"] };
    render(<BookEdition info={info({ firstVolumeYear: 2015, edition })} publishedYear={2015} />);
    expect(screen.getByText("Издательство: АСТ, 2022")).toBeInTheDocument();
    expect(screen.getByText("Перевод: Анна Ли")).toBeInTheDocument();
    expect(screen.queryByText(/Год издания|Первое отдельное издание|2015/)).not.toBeInTheDocument();
  });

  it("не повторяет год из шапки и не выводит год первого отдельного издания", () => {
    const edition = { publisher: "Print House", year: 2025 };
    render(<BookEdition info={info({ edition })} publishedYear={2025} />);
    expect(screen.getByText("Издательство: Print House")).toBeInTheDocument();
    expect(screen.queryAllByText(/2023|2025/)).toHaveLength(0);
  });

  it("скрывает справку, если в ней остался только год из шапки", () => {
    render(<BookEdition info={info({ edition: { year: 2022 } })} publishedYear={2022} />);
    expect(screen.queryByText("Об издании")).not.toBeInTheDocument();
  });

  it("без издателя сохраняет отличающийся год издания", () => {
    render(<BookEdition info={info({ edition: { year: 2022 } })} publishedYear={2015} />);
    expect(screen.getByText("Год издания: 2022")).toBeInTheDocument();
    expect(screen.queryByText(/Издательство|Первое отдельное издание/)).not.toBeInTheDocument();
  });

  it("помечает неофициальное название и подсказывает искать книгу по оригиналу", () => {
    render(<BookEdition info={info()} publishedYear={null} />);
    expect(screen.getByText("Voracious")).toBeVisible();
    expect(screen.getByText(/неофициальное название/i)).toHaveTextContent(/ищите книгу по оригинальному названию/i);
  });

  it("не отсылает к оригинальному названию, если его нет в карточке", () => {
    render(<BookEdition info={info({ originalTitle: null })} publishedYear={null} />);
    expect(screen.getByText(/неофициальное название/i)).not.toHaveTextContent(/ищите/i);
  });
});
