import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DnaStepFlow } from "./DnaStepFlow";

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

describe("DnaStepFlow", () => {
  it("начинается с 6 шкал калибровки и отображает вопрос шкалы 1, кнопка «Дальше» изначально заблокирована", () => {
    renderWithClient(<DnaStepFlow onComplete={vi.fn()} theme="craft" />);

    expect(screen.getByText(/Что вам нравится в книге\?/i)).toBeInTheDocument();
    expect(screen.getAllByText("Сюжет").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Рефлексия").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Дальше/i })).toBeDisabled();
  });

  it("формулирует вторую шкалу как эмоциональный вес, а не усилие чтения", () => {
    renderWithClient(<DnaStepFlow onComplete={vi.fn()} theme="craft" initialStep={1} />);

    expect(screen.getByText("Какой эмоциональный отклик вы ищете?")).toBeInTheDocument();
    expect(screen.getByText("Лёгкий отдых")).toBeInTheDocument();
    expect(screen.getByText("Глубокий катарсис")).toBeInTheDocument();
  });

  it("передаёт пояснение шкалы в accessible value для screen reader", () => {
    renderWithClient(<DnaStepFlow onComplete={vi.fn()} theme="craft" initialStep={1} />);

    expect(screen.getByRole("slider")).toHaveAttribute(
      "aria-valuetext",
      "Воздушное чтиво. Комедия, уют, лёгкость.",
    );
  });

  it("спрашивает о темпе повествования, а не о скорости чтения пользователя", () => {
    renderWithClient(<DnaStepFlow onComplete={vi.fn()} theme="craft" initialStep={2} />);

    expect(screen.getByText("Какой темп повествования вам ближе?")).toBeInTheDocument();
    expect(screen.getByText("Стремительный темп")).toBeInTheDocument();
    expect(screen.getByText("Медленное погружение")).toBeInTheDocument();
  });

  it("позволяет двигать ползунок, разблокирует кнопку «Дальше» и переходит на следующий шаг", async () => {
    const user = userEvent.setup();
    const onAxisChange = vi.fn();

    renderWithClient(
      <DnaStepFlow onComplete={vi.fn()} onAxisChange={onAxisChange} theme="craft" />
    );

    const nextBtn = screen.getByRole("button", { name: /Дальше/i });
    expect(nextBtn).toBeDisabled();

    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "ArrowRight" });

    expect(onAxisChange).toHaveBeenCalledWith("storyFocus", 5);
    expect(nextBtn).toBeEnabled();

    await user.click(nextBtn);

    // Перешли на вопрос 2
    expect(screen.getByText("Какой эмоциональный отклик вы ищете?")).toBeInTheDocument();
  });

  it("на 7-м шаге отображает ввод книг с автокомплитом, поле имени и кнопку «Запечатать билет»", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onNameChange = vi.fn();

    renderWithClient(
      <DnaStepFlow
        onComplete={onComplete}
        onNameChange={onNameChange}
        theme="light"
        initialStep={6}
        initialBooks={[
          { title: "Мастер и Маргарита" },
          { title: "1984" },
          { title: "Дюна" },
        ]}
      />
    );

    expect(screen.getByText(/Печать: ваши книги/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Название книги/i)).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Ваше имя или ник на билете/i);
    await user.type(nameInput, "Саша");
    expect(onNameChange).toHaveBeenLastCalledWith("Саша");

    const sealBtn = screen.getByRole("button", { name: /Запечатать билет/i });
    expect(sealBtn).toBeEnabled();
    await user.click(sealBtn);

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        customName: "Саша",
      })
    );
  });
});
