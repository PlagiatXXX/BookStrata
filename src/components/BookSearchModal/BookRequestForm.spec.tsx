import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BookRequestForm } from "./BookRequestForm";
import { sendFeedback } from "@/lib/feedbackApi";

vi.mock("@/lib/feedbackApi", () => ({
  sendFeedback: vi.fn(),
}));

describe("BookRequestForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sendFeedback).mockResolvedValue(undefined as never);
  });

  it("не отправляет форму без названия книги", async () => {
    render(<BookRequestForm onCancel={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: /отправить заявку/i }));

    expect(
      await screen.findByText(/укажите название книги/i),
    ).toBeInTheDocument();
    expect(sendFeedback).not.toHaveBeenCalled();
  });

  it("отправляет заявку с названием, автором и комментарием", async () => {
    render(<BookRequestForm onCancel={() => {}} />);

    fireEvent.change(screen.getByLabelText(/название книги/i), {
      target: { value: "  Белая полоса " },
    });
    fireEvent.change(screen.getByLabelText(/автор/i), {
      target: { value: " Дэвид Фостер Уоллес " },
    });
    fireEvent.change(screen.getByLabelText(/комментарий/i), {
      target: { value: " Её нет в каталоге " },
    });
    fireEvent.click(screen.getByRole("button", { name: /отправить заявку/i }));

    await waitFor(() => {
      expect(sendFeedback).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "book",
          message:
            "Название: Белая полоса\nАвтор: Дэвид Фостер Уоллес\nКомментарий: Её нет в каталоге",
          pageUrl: expect.any(String),
        }),
      );
    });
    expect(
      await screen.findByText(/заявка отправлена/i),
    ).toBeInTheDocument();
  });

  it("показывает ошибку, если отправка не удалась", async () => {
    vi.mocked(sendFeedback).mockRejectedValueOnce(new Error("network"));

    render(<BookRequestForm onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText(/название книги/i), {
      target: { value: "Белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: /отправить заявку/i }));

    expect(
      await screen.findByText(/не удалось отправить заявку/i),
    ).toBeInTheDocument();
  });

  it("вызывает onCancel по кнопке отмены", () => {
    const onCancel = vi.fn();
    render(<BookRequestForm onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: /отмена/i }));

    expect(onCancel).toHaveBeenCalled();
  });
});
