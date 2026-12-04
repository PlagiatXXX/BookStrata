// src/pages/BookPage/CharacterSpoiler.test.tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CharacterSpoiler } from "./CharacterSpoiler";

const TEXT = "В финале герой оказывается собственным отцом.";

describe("CharacterSpoiler", () => {
  it("по умолчанию скрыт, но текст остаётся в DOM (SEO/пререндер)", () => {
    render(<CharacterSpoiler text={TEXT} />);

    const trigger = screen.getByRole("button", { name: "Показать спойлер" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(TEXT)).toBeInTheDocument();
  });

  it("открывается по клику и закрывается повторным кликом", async () => {
    const user = userEvent.setup();
    render(<CharacterSpoiler text={TEXT} />);

    await user.click(screen.getByRole("button", { name: "Показать спойлер" }));
    const opened = screen.getByRole("button", { name: "Скрыть спойлер" });
    expect(opened).toHaveAttribute("aria-expanded", "true");

    await user.click(opened);
    expect(
      screen.getByRole("button", { name: "Показать спойлер" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("открывается с клавиатуры по Enter и Space", async () => {
    const user = userEvent.setup();
    render(<CharacterSpoiler text={TEXT} />);

    const trigger = screen.getByRole("button", { name: "Показать спойлер" });
    trigger.focus();

    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("button", { name: "Скрыть спойлер" }),
    ).toHaveAttribute("aria-expanded", "true");

    await user.keyboard(" ");
    expect(
      screen.getByRole("button", { name: "Показать спойлер" }),
    ).toHaveAttribute("aria-expanded", "false");
  });
});
