import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DemoOnboarding } from "./DemoOnboarding";

describe("DemoOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("рендерится как неблокирующая подсказка без затемняющего оверлея и не перекрывается правым углом с виджетом Букстража", () => {
    const { container } = render(
      <DemoOnboarding step={0} onNext={vi.fn()} onSkip={vi.fn()} />,
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.querySelector(".bg-black\\/40")).toBeNull();
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("md:left-6");
    expect(wrapper.className).toContain("z-60");
    expect(screen.getByRole("region")).toBeInTheDocument();
  });

  it("показывает шаг 1 и вызывает onNext при клике 'Далее'", () => {
    const onNext = vi.fn();
    render(<DemoOnboarding step={0} onNext={onNext} onSkip={vi.fn()} />);

    expect(screen.getByText(/вот твои книги/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Далее" }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("на шаге 2 подставляет названия полок, не содержит ссылок на соцсети и завершает тур", () => {
    const onNext = vi.fn();
    render(
      <DemoOnboarding
        step={1}
        onNext={onNext}
        onSkip={vi.fn()}
        tierNames={["Шедевр", "Отлично", "Плохо"]}
      />,
    );

    expect(screen.getByText(/шедевр/i)).toBeInTheDocument();
    expect(screen.getByText(/плохо/i)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /понятно/i }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("вызывает onSkip по кнопке закрытия", () => {
    const onSkip = vi.fn();
    render(<DemoOnboarding step={0} onNext={vi.fn()} onSkip={onSkip} />);

    fireEvent.click(screen.getByRole("button", { name: /пропустить обучение/i }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
