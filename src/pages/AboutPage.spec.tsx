import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import AboutPage from "./AboutPage";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/about"]}>
      <HelmetProvider>
        <AboutPage />
      </HelmetProvider>
    </MemoryRouter>,
  );
}

describe("AboutPage", () => {
  it("не показывает заглушки вместо фактов о проекте", () => {
    renderPage();

    expect(screen.queryByText(/Stay tuned/i)).not.toBeInTheDocument();
    expect(screen.queryByText("BookStrata в цифрах")).not.toBeInTheDocument();
  });

  it("делает карточки разделов кликабельными ссылками", () => {
    renderPage();

    expect(screen.getByRole("link", { name: /Тир-листы/ })).toHaveAttribute(
      "href",
      "/templates?section=public",
    );
    expect(screen.getByRole("link", { name: /Рейтинги и коллекции/ })).toHaveAttribute(
      "href",
      "/collections",
    );
    expect(screen.getByRole("link", { name: /Книжный ДНК/ })).toHaveAttribute(
      "href",
      "/reading-dna",
    );
    expect(screen.getByRole("link", { name: /^Блог/ })).toHaveAttribute("href", "/blog");
  });

  it("показывает блок автора проекта с якорем #author", () => {
    renderPage();

    const heading = screen.getByRole("heading", { name: "Автор проекта" });
    expect(heading.closest("section")).toHaveAttribute("id", "author");
    expect(screen.getByText("Фёдор", { selector: "h3" })).toBeInTheDocument();
    expect(screen.getByText("создатель BookStrata")).toBeInTheDocument();
  });

  it("показывает редакционную политику с якорем #editorial", () => {
    renderPage();

    const heading = screen.getByRole("heading", { name: "Редакционная политика" });
    expect(heading.closest("section")).toHaveAttribute("id", "editorial");
    expect(
      screen.getByText(/Если при подготовке материала использовались инструменты автоматизации или ИИ/i),
    ).toBeInTheDocument();
  });

  it("добавляет Person JSON-LD для автора проекта", () => {
    renderPage();

    const personLd = Array.from(
      document.querySelectorAll('script[type="application/ld+json"]'),
    )
      .map((el) => JSON.parse(el.textContent || "{}"))
      .find((data) => data["@type"] === "Person");

    expect(personLd).toMatchObject({
      "@type": "Person",
      name: "Фёдор",
      jobTitle: "создатель BookStrata",
      url: "https://bookstrata.ru/about#author",
    });
  });
});
