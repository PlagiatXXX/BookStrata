import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { sileo } from "sileo";
import { batchAddBooksFromSearch, type OpenLibraryBook } from "@/lib/bookSearchApi";
import { MemoryRouter } from "react-router-dom";
import { BookSearchModal } from "./BookSearchModal";

const searchMock = vi.fn().mockResolvedValue(0);
const results: OpenLibraryBook[] = [];
vi.mock("@/lib/bookSearchApi", () => ({ batchAddBooksFromSearch: vi.fn() }));

vi.mock("@/hooks/useBookSearch", () => ({
  useBookSearch: () => ({
    search: searchMock,
    results,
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

describe("BookSearchModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    results.length = 0;
    searchMock.mockResolvedValue(0);
  });

  function renderModal(onBookAdded = vi.fn()) {
    return render(
      <MemoryRouter>
        <BookSearchModal isOpen onClose={() => {}} tierListId="1" onBookAdded={onBookAdded} />
      </MemoryRouter>,
    );
  }

  it.each([0, 1])("сообщает о пропущенных книгах, добавлено %i из двух", async (count) => {
    const book = { title: "Дюна", author: "Герберт", coverUrl: "/cover", coverUrlLarge: null };
    results.push({ ...book, openLibraryKey: "a" }, { ...book, openLibraryKey: "b" });
    const added = count ? [{ ...book, id: 5, coverImageUrl: "/cover" }] : [];
    vi.mocked(batchAddBooksFromSearch).mockResolvedValueOnce(added);
    const onBookAdded = vi.fn();
    renderModal(onBookAdded);
    for (const button of screen.getAllByLabelText("Добавить в выбранное")) fireEvent.click(button);
    fireEvent.click(screen.getByText("Добавить (2)"));
    if (count) {
      await waitFor(() => expect(sileo.success).toHaveBeenCalledWith(expect.objectContaining({
        title: "Добавлена 1 книга", description: "1 книга уже в тир-листе",
      })));
      expect(onBookAdded).toHaveBeenCalledWith(added);
    } else {
      await waitFor(() => expect(sileo.info).toHaveBeenCalledWith(expect.objectContaining({ title: "Книги уже добавлены" })));
      expect(onBookAdded).not.toHaveBeenCalled();
    }
  });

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
