import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { ShelfStatusControl } from "@/components/ShelfStatusControl/ShelfStatusControl";
import { apiClient } from "@/lib/api-client";
import { BookshelfProvider } from "./BookshelfContext";

const auth = vi.hoisted(() => ({ isAuthenticated: true }));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api-client", () => ({ apiClient: { get: vi.fn(), put: vi.fn(), delete: vi.fn(), post: vi.fn() } }));
vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));

function openBook(id: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><BookshelfProvider>
        <ShelfStatusControl bookId={id} bookData={{ slug: "dune", title: "Дюна" }} />
        <ShelfStatusControl bookId="curated_other" bookData={{ slug: "other" }} />
      </BookshelfProvider></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  auth.isAuthenticated = true;
});

it("до ответа на добавление блокирует меню только у сохраняемой книги", async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce([]).mockImplementation(() => new Promise(() => {}));
  let finish!: () => void;
  vi.mocked(apiClient.put).mockImplementation(() => new Promise((resolve) => {
    finish = () => resolve({ bookId: 42, slug: "dune" });
  }));
  const user = userEvent.setup();
  openBook("curated_1");
  await user.click((await screen.findAllByText("На полку"))[0]);
  await user.click(screen.getByText("Хочу прочитать"));
  const trigger = await screen.findByRole("button", { name: "Хочу прочитать" });
  expect(trigger).toBeDisabled();
  expect(screen.getByRole("button", { name: "На полку" })).toBeEnabled();
  finish();
  await waitFor(() => expect(trigger).toBeEnabled());
  await user.click(trigger);
  await user.click(screen.getByText("Убрать с полки"));
  await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith("/shelf/books/42"));
});

it("после сохранения из подборки смена статуса использует ID, возвращённый сервером", async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce([]).mockImplementation(() => new Promise(() => {}));
  vi.mocked(apiClient.put).mockResolvedValue({ bookId: 42, slug: "dune" });
  const user = userEvent.setup();
  openBook("curated_1");
  await user.click((await screen.findAllByText("На полку"))[0]);
  await user.click(screen.getByText("Хочу прочитать"));
  await waitFor(() => expect(apiClient.get).toHaveBeenCalledTimes(2));
  await user.click(screen.getByRole("button", { name: "Хочу прочитать" }));
  await user.click(screen.getByRole("menuitemradio", { name: "Хочу прочитать" }));
  expect(apiClient.put).toHaveBeenCalledTimes(1);
  expect(apiClient.delete).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Хочу прочитать" }));
  await user.click(screen.getByText("Читаю"));
  await waitFor(() => expect(apiClient.put).toHaveBeenLastCalledWith("/shelf/books/42", { status: "reading" }));
});

it("смена статуса гостем из карточки без slug сохраняет связь с подборкой", async () => {
  auth.isAuthenticated = false;
  localStorage.setItem("bs-shelf", JSON.stringify({ "42": "want_to_read" }));
  localStorage.setItem("bs-shelf-meta", JSON.stringify({ "42": { title: "Дюна", slug: "dune" } }));
  const user = userEvent.setup();
  const first = render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BookshelfProvider>
    <ShelfStatusControl bookId="42" bookData={{ title: "Дюна" }} />
  </BookshelfProvider></MemoryRouter></QueryClientProvider>);
  await user.click(screen.getByText("Хочу прочитать"));
  await user.click(screen.getByText("Читаю"));
  first.unmount();
  openBook("curated_1");
  expect(screen.getByRole("button", { name: "Читаю" })).toBeVisible();
});

it("после загрузки полки находит книгу подборки и удаляет только её, даже если статус совпадает", async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce([
    { bookId: 1, slug: "other", status: "want_to_read" },
    { bookId: 42, slug: "dune", status: "want_to_read" },
  ]).mockImplementation(() => new Promise(() => {}));
  openBook("curated_1");
  const user = userEvent.setup();
  const [trigger] = await screen.findAllByRole("button", { name: "Хочу прочитать" });
  await user.click(trigger);
  await user.click(screen.getByText("Убрать с полки"));
  await waitFor(() => expect(apiClient.delete).toHaveBeenCalledWith("/shelf/books/42"));
  expect(trigger).toHaveTextContent("На полку");
  expect(screen.getByRole("button", { name: "Хочу прочитать" })).toBeVisible();
});

it("распознаёт внешний результат только с тем же источником и ID", async () => {
  vi.mocked(apiClient.get).mockResolvedValue([{ bookId: 42, source: "google_books", externalId: "123", status: "reading" }]);
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BookshelfProvider>
    <ShelfStatusControl bookId="google-123" bookData={{ source: "google_books", externalId: "123" }} />
    <ShelfStatusControl bookId="other-123" bookData={{ source: "livelib", externalId: "123" }} />
  </BookshelfProvider></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole("button", { name: "Читаю" })).toBeVisible();
  expect(screen.getByRole("button", { name: "На полку" })).toBeVisible();
});

it("гость после перезагрузки меняет статус из каталога в исходной записи подборки", async () => {
  auth.isAuthenticated = false;
  const user = userEvent.setup();
  const first = openBook("curated_1");
  await user.click(screen.getAllByText("На полку")[0]);
  await user.click(screen.getByText("Хочу прочитать"));
  first.unmount();
  const second = openBook("42");
  await user.click(screen.getByRole("button", { name: "Хочу прочитать" }));
  await user.click(screen.getByText("Читаю"));
  second.unmount();
  openBook("curated_1");
  expect(screen.getByRole("button", { name: "Читаю" })).toBeVisible();
});
