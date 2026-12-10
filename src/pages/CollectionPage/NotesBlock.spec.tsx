import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { NotesBlock } from "./NotesBlock";

describe("NotesBlock", () => {
  it("renders the editorial note alongside the collection excerpt", () => {
    render(
      <NotesBlock
        excerpt="Краткое описание"
        editorialNote="Почему эти книги вошли в подборку"
      />,
    );

    expect(screen.getByRole("blockquote")).toHaveTextContent("Краткое описание");
    expect(screen.getByText("Почему эти книги вошли в подборку")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Заметки кураторской коллегии" }),
    ).toBeInTheDocument();
  });

  it("заголовок — мелкая плашка eyebrow, а не гигантский глобальный h2", () => {
    render(<NotesBlock excerpt="Кратко" editorialNote="Текст заметки" />);

    const heading = screen.getByRole("heading", {
      level: 2,
      name: "Заметки кураторской коллегии",
    });
    expect(heading.className).toContain("text-[0.6875rem]");
    expect(heading.className).toContain("uppercase");
  });

  const LONG_NOTE =
    "Топ-15 книг открывает вечная классика Диккенса с рейтингом 9,2. Рядом — уютные романы «Дух Рождества» и «Ферма „Лавлайт“» Б.К. Борисон, а также «Новый год с Асей Лавринович». Для тех, кто ищет, что почитать на Новый год дома с пледом, здесь есть «Пусть идёт снег» Джона Грина. Отметьте прочитанные книги и создайте свою версию рейтинга.";

  it("длинную редакционную заметку сворачивает после двух предложений, остальное — под кнопкой", () => {
    render(<NotesBlock excerpt="Кратко" editorialNote={LONG_NOTE} />);

    // превью: первые два предложения видны целиком (инициалы «Б.К.» не разрезают предложение)
    expect(screen.getByText(/открывает вечная классика Диккенса/)).toBeInTheDocument();
    const secondSentence = screen.getByText(/«Новый год с Асей Лавринович»/);
    expect(secondSentence.closest("[hidden]")).toBeNull();

    // хвост присутствует в DOM (SEO/prerender), но спрятан до раскрытия
    const tail = screen.getByText(/Отметьте прочитанные книги/);
    expect(tail.closest("[hidden]")).not.toBeNull();

    const toggle = screen.getByRole("button", { name: /Читать полностью/ });
    fireEvent.click(toggle);

    expect(tail.closest("[hidden]")).toBeNull();
    expect(screen.getByRole("button", { name: /Свернуть/ })).toBeInTheDocument();
  });

  it("короткую заметку показывает целиком без кнопки раскрытия", () => {
    render(<NotesBlock excerpt="Кратко" editorialNote="Одно предложение. Второе предложение." />);

    expect(screen.getByText(/Одно предложение\. Второе/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Читать полностью/ })).toBeNull();
  });

  it("длинный excerpt в цитате обрезает с многоточием", () => {
    const longExcerpt = "Рождественские книги 2026: " + "уютные романы и зимнее фэнтези ".repeat(8);
    render(<NotesBlock excerpt={longExcerpt} editorialNote={undefined} />);

    const quote = screen.getByRole("blockquote");
    expect(quote.textContent).toContain("Рождественские книги 2026:");
    expect(quote.textContent?.trim().endsWith("…»")).toBe(true);
    expect(quote.textContent!.length).toBeLessThan(longExcerpt.length);
  });
});
