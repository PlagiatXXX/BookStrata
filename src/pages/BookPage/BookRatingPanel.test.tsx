// src/pages/BookPage/BookRatingPanel.test.tsx
// Рейтинг BookStrata (§3): «Пока нет оценок», прочерк своей оценки,
// слайдер на 5,0 не считается оценкой, гость без слайдера.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { BookRatingPanel } from "./BookRatingPanel";

const navigateMock = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useLocation: () => ({ pathname: "/books/velikij-getssbi" }),
  };
});

const useAuthMock = vi.fn(() => ({
  user: { id: 1 } as { id: number } | null,
  isLoading: false,
}));
vi.mock("@/hooks/useAuthContext", () => ({ useAuth: () => useAuthMock() }));

const mutateMock = vi.fn();
const ratingsMock = vi.fn(() => ({
  data: { count: 12, averages: {}, overall: 7.1 },
}));
const myRatingMock = vi.fn(() => ({ data: null as never }));
vi.mock("@/hooks/useBookRating", () => ({
  useBookRatings: (...args: unknown[]) =>
    (ratingsMock as (...a: unknown[]) => unknown)(...args),
  useMyBookRating: (...args: unknown[]) =>
    (myRatingMock as (...a: unknown[]) => unknown)(...args),
  useRateBook: () => ({ mutate: mutateMock, isPending: false }),
}));

function renderPanel(externalRating?: React.ComponentProps<typeof BookRatingPanel>["externalRating"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <BookRatingPanel bookId={42} externalRating={externalRating} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const externalRating = {
  value: 9.3,
  votes: 1561,
  platforms: [
    { key: "litres", label: "ЛитРес", score: 4.8, scale: 5, votes: 787, normalized: 9.6 },
    { key: "livelib", label: "LiveLib", score: 4.5, scale: 5, votes: 774, normalized: 9 },
  ],
};

describe("BookRatingPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({ user: { id: 1 }, isLoading: false });
    ratingsMock.mockReturnValue({
      data: { count: 12, averages: {}, overall: 7.1 },
    } as never);
    myRatingMock.mockReturnValue({ data: null } as never);
  });

  it("показывает средний балл читателей и число оценок", () => {
    renderPanel();
    expect(screen.getByText("Рейтинг BookStrata")).toBeTruthy();
    expect(screen.getByText("7.1")).toBeTruthy();
    expect(screen.getByText("12 оценок")).toBeTruthy();
  });

  it("при нуле оценок показывает «Пока нет оценок», а не ноль", () => {
    ratingsMock.mockReturnValue({
      data: { count: 0, averages: {}, overall: null },
    } as never);
    renderPanel();
    expect(screen.getByText("Пока нет оценок")).toBeTruthy();
    expect(screen.queryByText("0.0")).toBeNull();
  });

  it("до голосования своя оценка — прочерк, слайдер стоит на 5,0 и не отправляется", () => {
    renderPanel();
    const slider = screen.getByRole("slider") as HTMLInputElement;
    expect(slider.value).toBe("5");
    expect(
      screen.getByLabelText("Вы ещё не поставили оценку").textContent,
    ).toBe("—");

    const submit = screen.getByRole("button", { name: "Поставить оценку" });
    expect(submit).toBeDisabled();
  });

  it("после сдвига слайдера показывает число и отправляет оценку", () => {
    renderPanel();
    const slider = screen.getByRole("slider") as HTMLInputElement;
    fireEvent.change(slider, { target: { value: "6.3" } });

    expect(screen.getByLabelText("Ваша оценка 6.3 из 10")).toBeTruthy();
    const submit = screen.getByRole("button", { name: "Поставить оценку" });
    expect(submit).not.toBeDisabled();

    fireEvent.click(submit);
    expect(mutateMock).toHaveBeenCalledWith(6.3, expect.anything());
  });

  it("после сохранения слайдер скрыт, есть «Изменить оценку»", () => {
    myRatingMock.mockReturnValue({
      data: { ratings: { overall: 8.5 } },
    } as never);
    renderPanel();

    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByLabelText("Ваша оценка 8.5 из 10").textContent).toBe(
      "8.5",
    );

    fireEvent.click(screen.getByRole("button", { name: "Изменить оценку" }));
    // слайдер вернулся с сохранённым значением
    expect((screen.getByRole("slider") as HTMLInputElement).value).toBe("8.5");
  });

  it("подгрузившаяся с сервера оценка перебивает позицию слайдера", () => {
    // Пока запрос моей оценки летел, слайдер стоял на 5,0 — после ответа
    // показываем сохранённую оценку и прячем слайдер.
    myRatingMock.mockReturnValue({
      data: { ratings: { overall: 4.2 } },
    } as never);
    renderPanel();

    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.getByLabelText("Ваша оценка 4.2 из 10").textContent).toBe(
      "4.2",
    );
  });

  it("ошибка сохранения возвращает слайдер, оценка остаётся неподтверждённой", () => {
    mutateMock.mockImplementation(
      (_value: number, options?: { onError?: () => void }) => {
        options?.onError?.();
      },
    );
    renderPanel();
    const slider = screen.getByRole("slider") as HTMLInputElement;
    fireEvent.change(slider, { target: { value: "7" } });

    fireEvent.click(screen.getByRole("button", { name: "Поставить оценку" }));

    // Оценка не сохранилась: слайдер снова доступен и показывает выбор
    expect(screen.getByRole("slider")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Поставить оценку" }),
    ).toBeTruthy();
    expect(screen.getByLabelText("Ваша оценка 7.0 из 10")).toBeTruthy();
  });

  it("гость видит балл и приглашение войти, слайдера нет", () => {
    useAuthMock.mockReturnValue({ user: null, isLoading: false });
    renderPanel();

    expect(screen.getByText("7.1")).toBeTruthy();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByText("Ваша оценка")).toBeNull();

    fireEvent.click(screen.getByText("Войдите, чтобы оценить"));
    expect(navigateMock).toHaveBeenCalledWith(
      "/auth?redirect=%2Fbooks%2Fvelikij-getssbi",
    );
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it("не подмешивает каталожную оценку: панель не принимает редакционный балл", () => {
    // Компонент больше не знает про Book.rating — единственный источник это API
    ratingsMock.mockReturnValue({
      data: { count: 0, averages: { style: 9 }, overall: null },
    } as never);
    renderPanel();
    expect(screen.getByText("Пока нет оценок")).toBeTruthy();
  });

  it("показывает внешний рейтинг над рейтингом читателей и раскрывает площадки (§3.3)", () => {
    renderPanel(externalRating);

    expect(screen.getByText("Внешний рейтинг")).toBeInTheDocument();
    expect(screen.getByText("9.3")).toBeInTheDocument();
    expect(screen.getByText(/1561 оценка|1561 оценки|1561 оценок/)).toBeInTheDocument();
    // Площадки — внутри раскрывающейся подписи
    expect(screen.getByText("ЛитРес")).toBeInTheDocument();
    expect(screen.getByText("LiveLib")).toBeInTheDocument();
    // Рейтинг сообщества остаётся отдельным блоком
    expect(screen.getByText("Рейтинг BookStrata")).toBeInTheDocument();
  });

  it("скрывает строку внешнего рейтинга без данных", () => {
    renderPanel(null);
    expect(screen.queryByText("Внешний рейтинг")).toBeNull();
  });
});
