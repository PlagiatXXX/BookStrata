import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { IntentSurveyTab } from "./IntentSurveyTab";

const emptyReport = {
  days: 30,
  sourceGroup: null,
  impressions: 0,
  respondents: 0,
  answeredImpressions: 0,
  dismissedImpressions: 0,
  incompleteImpressions: 0,
  uniqueBrowsersWithShown: 0,
  uniqueBrowsersWithAnswer: 0,
  answerRate: null,
  dismissRate: null,
  intents: [],
};

describe("IntentSurveyTab", () => {
  it("показывает пустое состояние и позволяет менять фильтры", async () => {
    const onFiltersChange = vi.fn();
    const user = userEvent.setup();

    render(
      <IntentSurveyTab
        data={emptyReport}
        isLoading={false}
        days={30}
        sourceGroup="all"
        onFiltersChange={onFiltersChange}
      />,
    );

    expect(screen.getByText("Ответов пока нет")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "7 дней" }));
    await user.click(screen.getByRole("button", { name: "Поиск" }));

    expect(onFiltersChange).toHaveBeenCalledWith({
      days: 7,
      sourceGroup: "all",
    });
    expect(onFiltersChange).toHaveBeenCalledWith({
      days: 30,
      sourceGroup: "search",
    });
  });

  it("рисует горизонтальные бары целей с абсолютным числом и долей", () => {
    render(
      <IntentSurveyTab
        data={{
          ...emptyReport,
          impressions: 10,
          respondents: 2,
          answeredImpressions: 2,
          dismissedImpressions: 3,
          incompleteImpressions: 5,
          uniqueBrowsersWithShown: 4,
          uniqueBrowsersWithAnswer: 2,
          answerRate: 0.5,
          dismissRate: 0.3,
          intents: [{ intent: "buy", count: 1, share: 0.5 }],
        }}
        isLoading={false}
        days={30}
        sourceGroup="all"
        onFiltersChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Найти, где купить")).toBeInTheDocument();
    expect(screen.getByText("1 · 50%")).toBeInTheDocument();
    expect(screen.getByText("Уникальные браузеры с показом")).toBeInTheDocument();
    expect(screen.getByText("Уникальные браузеры с ответом")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
  });
});
