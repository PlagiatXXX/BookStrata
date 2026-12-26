// src/pages/BookPage/BookQuoteBlock.test.tsx
// Цитата — отдельный блок вне лонгрида (§1.3): текст, подпись по виду
// цитаты и раскрываемые источники (§2.1).
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BookQuoteBlock } from "./BookQuoteBlock";

describe("BookQuoteBlock", () => {
  it("по умолчанию подписывает цитату названием книги", () => {
    render(
      <BookQuoteBlock
        quote={{ icon: "format_quote", title: "", text: "И вот я снова в том лете" }}
        bookTitle="Ночь нежна"
        bookAuthor="Фрэнсис Скотт Фицджеральд"
      />,
    );

    expect(
      screen.getByText("И вот я снова в том лете"),
    ).toBeInTheDocument();
    expect(screen.getByText("Из книги «Ночь нежна»")).toBeInTheDocument();
  });

  it("подписывает посвящение, эпиграф и слова автора", () => {
    const { unmount } = render(
      <BookQuoteBlock
        quote={{
          icon: "format_quote",
          title: "Посвящение автора",
          text: "Посвящается всем, кто остался",
          quoteKind: "dedication",
        }}
        bookTitle="Хет-трик"
      />,
    );
    expect(screen.getByText("Посвящение автора")).toBeInTheDocument();
    unmount();

    const { unmount: unmountEpigraph } = render(
      <BookQuoteBlock
        quote={{
          icon: "format_quote",
          title: "Оскар Уайльд",
          text: "Красота в глазах смотрящего",
          quoteKind: "epigraph",
        }}
        bookTitle="Портрет Дориана Грея"
      />,
    );
    expect(
      screen.getByText("Эпиграф к роману · Оскар Уайльд"),
    ).toBeInTheDocument();
    unmountEpigraph();

    render(
      <BookQuoteBlock
        quote={{
          icon: "format_quote",
          title: "",
          text: "Я писал эту книгу три года",
          quoteKind: "author_words",
        }}
        bookTitle="Хет-трик"
        bookAuthor="Оливия Линдон"
      />,
    );
    expect(screen.getByText("Оливия Линдон · Из интервью")).toBeInTheDocument();
  });

  it("у цитаты свои источники", () => {
    render(
      <BookQuoteBlock
        quote={{
          icon: "format_quote",
          title: "",
          text: "Цитата",
          sources: [
            { title: "Эксмо, фрагмент", url: "https://cdn.eksmo.ru/a.pdf" },
          ],
        }}
        bookTitle="Тринадцать"
      />,
    );
    expect(screen.getByRole("button", { name: "Источник" })).toBeInTheDocument();
  });

  it("без источников подписи «Источник» нет", () => {
    render(
      <BookQuoteBlock
        quote={{ icon: "format_quote", title: "", text: "Цитата" }}
        bookTitle="Тринадцать"
      />,
    );
    expect(screen.queryByRole("button", { name: /Источник/ })).toBeNull();
  });

  it("держит цитату типографикой: без иконки, с крупной кавычкой", () => {
    const { container } = render(
      <BookQuoteBlock
        quote={{ icon: "format_quote", title: "", text: "И вот я снова в том лете" }}
        bookTitle="Ночь нежна"
      />,
    );
    // Иконка Material Symbols больше не нужна
    expect(
      container.querySelector(".material-symbols-rounded, [data-icon]"),
    ).toBeNull();
    const mark = container.querySelector('[aria-hidden="true"]');
    expect(mark?.textContent).toBe("\u201c");
  });
});
