// src/pages/AdminAnalyticsPage/components/PageUsefulnessTab.spec.tsx
// «Полезность книжных страниц» (§9.5): сводка по двум вопросам, таблица книг,
// отдельный учёт «Уже читал», пометка предварительных данных и архив опроса.
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PageUsefulnessTab } from "./PageUsefulnessTab";
import { formatUsefulness } from "./usefulnessFormat";
import type { BookQuestionsReport } from "@/lib/analyticsApi";

const report: BookQuestionsReport = {
  days: 30,
  sourceGroup: null,
  questions: [
    {
      question: "facts_value",
      shown: 20,
      answered: 12,
      yes: 8,
      no: 2,
      alreadyRead: 2,
      usefulness: 0.8,
      preliminary: false,
    },
    {
      question: "guide_value",
      shown: 12,
      answered: 5,
      yes: 2,
      no: 1,
      alreadyRead: 2,
      usefulness: 2 / 3,
      preliminary: true,
    },
  ],
  books: [
    {
      question: "guide_value",
      bookId: 7,
      bookSlug: "dune",
      bookTitle: "Дюна",
      shown: 12,
      answered: 13,
      yes: 8,
      no: 2,
      alreadyRead: 5,
      usefulness: 0.8,
      preliminary: false,
    },
  ],
};

function renderTab(
  overrides: Partial<BookQuestionsReport> = {},
  flags: { isError?: boolean } = {},
) {
  return render(
    <MemoryRouter>
      <PageUsefulnessTab
        data={{ ...report, ...overrides }}
        isLoading={false}
        isError={flags.isError}
        days={30}
        sourceGroup="all"
        onFiltersChange={vi.fn()}
        archivedSurvey={undefined}
        archivedLoading={false}
      />
    </MemoryRouter>,
  );
}

describe("formatUsefulness", () => {
  it("показывает долю вместе с числами", () => {
    expect(formatUsefulness({ yes: 8, no: 2, usefulness: 0.8 })).toBe(
      "80% (8 из 10)",
    );
  });

  it("без пар «Да»/«Нет» показателя нет", () => {
    expect(formatUsefulness({ yes: 0, no: 0, usefulness: null })).toBeNull();
  });
});

describe("PageUsefulnessTab", () => {
  it("называется «Полезность книжных страниц» и показывает оба вопроса", () => {
    renderTab();

    expect(
      screen.getByRole("heading", { name: "Полезность книжных страниц" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Узнали что-то новое о книге?"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Помогли определиться с книгой?").length,
    ).toBeGreaterThan(0);
  });

  it("показывает «80% (8 из 10)» и «Уже читал» отдельно", () => {
    renderTab();

    expect(screen.getAllByText("80% (8 из 10)").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Уже читал: 2/).length).toBeGreaterThan(0);
  });

  it("помечает предварительные данные", () => {
    renderTab();
    expect(screen.getByText(/Предварительно: мало ответов/)).toBeInTheDocument();
  });

  it("в таблице по книгам есть ссылка на книгу и результат", () => {
    renderTab();

    const link = screen.getByRole("link", { name: "Дюна" });
    expect(link).toHaveAttribute("href", "/books/dune");

    const row = screen.getByRole("row", { name: /Дюна/ });
    expect(within(row).getByText("80% (8 из 10)")).toBeInTheDocument();
    expect(within(row).getByText("5")).toBeInTheDocument();
  });

  it("не показывает 0% полезности, когда «Да» и «Нет» нет", () => {
    renderTab({
      books: [
        {
          question: "facts_value",
          bookId: 3,
          bookSlug: null,
          bookTitle: null,
          shown: 4,
          answered: 4,
          yes: 0,
          no: 0,
          alreadyRead: 4,
          usefulness: null,
          preliminary: true,
        },
      ],
    });

    const row = screen.getByRole("row", { name: /Книга #3/ });
    expect(within(row).getByText("—")).toBeInTheDocument();
    expect(within(row).queryByText(/0% /)).toBeNull();
  });

  it("архив опроса о цели визита лежит отдельно", () => {
    renderTab();
    expect(
      screen.getByText(/Опрос о цели визита — архив/),
    ).toBeInTheDocument();
  });

  it("без ответов за период объясняет пустоту", () => {
    renderTab({ questions: [], books: [] });
    expect(screen.getByText("За выбранный период ответов нет.")).toBeInTheDocument();
  });

  it("сбой запроса не выдаётся за отсутствие ответов (§9.5)", () => {
    renderTab({ questions: [], books: [] }, { isError: true });

    expect(
      screen.getByText(/Не удалось загрузить отчёт полезности/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("За выбранный период ответов нет."),
    ).toBeNull();
  });
});
