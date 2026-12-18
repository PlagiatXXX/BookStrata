import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sendFeedback: vi.fn() }));

vi.mock("@/lib/feedbackApi", () => ({
  sendFeedback: mocks.sendFeedback,
}));

import { BookPageFeedbackPrompt } from "./BookPageFeedbackPrompt";

describe("BookPageFeedbackPrompt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendFeedback.mockResolvedValue(undefined);
  });

  it("показывает вопрос и раскрывает форму по кнопке", async () => {
    const user = userEvent.setup();
    render(<BookPageFeedbackPrompt pageUrl="/books/koul" />);

    expect(
      screen.getByRole("heading", {
        name: /что бы вы хотели видеть на странице книги ещё/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Ваше пожелание")).toBeNull();

    await user.click(screen.getByRole("button", { name: /оставить пожелание/i }));
    expect(screen.getByLabelText("Ваше пожелание")).toBeInTheDocument();
  });

  it("отправляет пожелание через существующий feedback API", async () => {
    const user = userEvent.setup();
    render(<BookPageFeedbackPrompt pageUrl="/books/koul" />);

    await user.click(screen.getByRole("button", { name: /оставить пожелание/i }));
    const textarea = screen.getByLabelText("Ваше пожелание");
    const submit = screen.getByRole("button", { name: /отправить пожелание/i });
    expect(submit).toBeDisabled();

    await user.type(textarea, "Хочу видеть больше цитат");
    expect(submit).not.toBeDisabled();
    await user.click(submit);

    await waitFor(() =>
      expect(mocks.sendFeedback).toHaveBeenCalledWith({
        type: "feature",
        message: "Хочу видеть больше цитат",
        pageUrl: "/books/koul",
      }),
    );
    expect(
      await screen.findByText(/спасибо! пожелание отправлено/i),
    ).toBeInTheDocument();
  });

  it("показывает ошибку при неудачной отправке", async () => {
    mocks.sendFeedback.mockRejectedValueOnce(new Error("offline"));
    const user = userEvent.setup();
    render(<BookPageFeedbackPrompt pageUrl="/books/koul" />);

    await user.click(screen.getByRole("button", { name: /оставить пожелание/i }));
    await user.type(screen.getByLabelText("Ваше пожелание"), "Идея");
    await user.click(screen.getByRole("button", { name: /отправить пожелание/i }));

    expect(
      await screen.findByText(/не удалось отправить пожелание/i),
    ).toBeInTheDocument();
  });
});
