import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BookSearchModal } from "./BookSearchModal";

const searchMock = vi.fn().mockResolvedValue(0);

vi.mock("@/hooks/useBookSearch", () => ({
  useBookSearch: () => ({
    search: searchMock,
    results: [],
    isLoading: false,
    isLoadingMore: false,
    hasMore: false,
    totalResults: 0,
    clearResults: vi.fn(),
  }),
}));

vi.mock("@/components/BookViewModal/BookViewModal", () => ({
  BookViewModal: () => null,
}));

vi.mock("sileo", () => ({
  sileo: { success: vi.fn(), error: vi.fn(), info: vi.fn(), action: vi.fn() },
}));

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn(),
}));

describe("BookSearchModal: заявка на книгу в пустом состоянии", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchMock.mockResolvedValue(0);
  });

  function renderModal() {
    return render(
      <MemoryRouter>
        <BookSearchModal isOpen onClose={() => {}} tierListId="1" />
      </MemoryRouter>,
    );
  }

  it("после пустого поиска показывает кнопку «Предложить книгу»", async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "уоллес белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));

    expect(
      await screen.findByRole("button", { name: /предложить книгу/i }),
    ).toBeInTheDocument();
  });

  it("по кнопке открывает форму заявки с полем названия", async () => {
    renderModal();

    fireEvent.change(screen.getByLabelText("Поиск книг"), {
      target: { value: "уоллес белая полоса" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Найти" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /предложить книгу/i }),
    );

    expect(await screen.findByLabelText(/название книги/i)).toBeInTheDocument();
  });
});
