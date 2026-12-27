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
  it("не показывает издатель-токен формата, дубль года и тип произведения", () => {
    render(<BookEdition info={info()} />);
    expect(screen.queryByText(/Издательство: ebook/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Первое отдельное издание/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Тип произведения/)).not.toBeInTheDocument();
    expect(screen.getByText(/Год издания: 2023/)).toBeInTheDocument();
  });

  it.each([" PRINT ", "Электронная   книга", " E-Book ", "бумажная", "Audio", "Аудиокнига"])(
    "скрывает пустую справку, если в издательстве записан формат %s",
    publisher => {
      render(<BookEdition info={info({ firstVolumeYear: null, edition: { publisher } })} />);
      expect(screen.queryByText("Об издании")).not.toBeInTheDocument();
    },
  );

  it("оставляет реального издателя и оба года, если они разные", () => {
    render(<BookEdition info={info({ edition: { publisher: "Print House", year: 2025 } })} />);
    expect(screen.getByText("Издательство: Print House")).toBeInTheDocument();
    expect(screen.getByText("Первое отдельное издание: 2023")).toBeInTheDocument();
    expect(screen.getByText("Год издания: 2025")).toBeInTheDocument();
  });

  it("помечает неофициальное название и подсказывает искать книгу по оригиналу", () => {
    render(<BookEdition info={info()} />);
    expect(screen.getByText("Voracious")).toBeVisible();
    expect(screen.getByText(/неофициальное название/i)).toHaveTextContent(/ищите книгу по оригинальному названию/i);
  });

  it("не отсылает к оригинальному названию, если его нет в карточке", () => {
    render(<BookEdition info={info({ originalTitle: null })} />);
    expect(screen.getByText(/неофициальное название/i)).not.toHaveTextContent(/ищите/i);
  });
});
