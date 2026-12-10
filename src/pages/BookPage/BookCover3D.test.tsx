// src/pages/BookPage/BookCover3D.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { BookCover3D } from "./BookCover3D";

describe("BookCover3D", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерит статичную обложку без видео и подсказок, если liveVideoUrl не передан", () => {
    const { container } = render(
      <BookCover3D
        coverImageUrl="https://bookstrata.ru/img/test.webp"
        title="Тестовая книга"
      />,
    );

    const img = screen.getByAltText("Обложка книги «Тестовая книга»");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "https://bookstrata.ru/img/test.webp");
    expect(img).toHaveAttribute("fetchpriority", "high");

    // Никаких видео или подсказок
    expect(container.querySelector("video")).toBeNull();
    expect(screen.queryByText(/Наведи мышь/i)).toBeNull();
    expect(screen.queryByText(/Оживить обложку/i)).toBeNull();
  });

  it("рендерит элемент video с preload='none' и aria-hidden='true', когда передан liveVideoUrl", () => {
    const { container } = render(
      <BookCover3D
        coverImageUrl="https://bookstrata.ru/img/test.webp"
        title="Тестовая книга"
        liveVideoUrl="https://bookstrata.ru/video/test.mp4"
      />,
    );

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(video).toHaveAttribute("src", "https://bookstrata.ru/video/test.mp4");
    expect(video).toHaveAttribute("preload", "none");
    expect(video).toHaveAttribute("aria-hidden", "true");
    expect(video).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText(/Наведи мышь/i)).toBeInTheDocument();
  });

  it("рендерит флажок 18+ на обложке, если ageRating='18+'", () => {
    const { container } = render(
      <BookCover3D
        coverImageUrl="https://bookstrata.ru/img/test.webp"
        title="Тестовая книга"
        ageRating="18+"
      />,
    );

    const badge = container.querySelector(".book-cover-badge-18");
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent("18+");
  });

  it("poster-glow рендерится как img (обнаружение при парсинге HTML, а не фоном после монтирования)", () => {
    const { container } = render(
      <BookCover3D
        coverImageUrl="https://bookstrata.ru/img/test.webp"
        title="Тестовая книга"
      />,
    );

    const glow = container.querySelector("img.poster-glow");
    expect(glow).not.toBeNull();
    expect(glow).toHaveAttribute("src", "https://bookstrata.ru/img/test.webp");
    expect(glow).toHaveAttribute("alt", "");
    expect(glow).toHaveAttribute("aria-hidden", "true");
    // Фоновая картинка обложки не используется: браузер находит её поздно
    const withBg = Array.from(container.querySelectorAll<HTMLElement>("[style]")).some((el) =>
      el.style.backgroundImage.includes("test.webp"),
    );
    expect(withBg).toBe(false);
  });

  it("не рендерит флажок 18+, если ageRating не указан или меньше 18+", () => {
    const { container } = render(
      <BookCover3D
        coverImageUrl="https://bookstrata.ru/img/test.webp"
        title="Тестовая книга"
        ageRating="16+"
      />,
    );

    expect(container.querySelector(".book-cover-badge-18")).toBeNull();
  });
});
