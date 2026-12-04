import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookIntentSurvey } from "./BookIntentSurvey";

vi.mock("@/lib/analyticsApi", () => ({
  apiTrackEvent: vi.fn().mockResolvedValue(undefined),
}));

import { apiTrackEvent } from "@/lib/analyticsApi";

const mockApiTrackEvent = vi.mocked(apiTrackEvent);

function renderSurvey() {
  return render(
    <BookIntentSurvey
      bookTitle="Великий Гэтсби"
      sourceGroup="search"
      onCreateTierList={vi.fn()}
    />,
  );
}

describe("BookIntentSurvey", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    mockApiTrackEvent.mockResolvedValue(undefined);
  });

  it("показывает приветствие и все цели визита в доступном диалоге", async () => {
    renderSurvey();

    expect(
      await screen.findByRole("dialog", { name: /привет! не будем гадать/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/выберите один ответ/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /скачать книгу/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /читать онлайн/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /слушать аудиокнигу/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /найти, где купить/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /узнать о книге/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /почитать мнения/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /другое/i })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /пройти тест какой я читатель/i }),
    ).toHaveAttribute("href", "/reading-dna?tab=test");
    expect(document.querySelector("[data-history-note]")).toBeInTheDocument();
    expect(document.querySelector("[data-history-smiley]")).toBeInTheDocument();
    expect(document.querySelector("[data-history-palm]")).toBeInTheDocument();
    expect(document.querySelector("[data-history-oval]")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockApiTrackEvent).toHaveBeenCalledWith(
        "intent_survey_shown",
        expect.objectContaining({
          sourceGroup: "search",
          surveyInstanceId: expect.any(String),
        }),
        expect.any(String),
      );
    });
  });

  it("после выбора честно отвечает и предлагает создать тир-лист", async () => {
    const user = userEvent.setup();
    const onCreateTierList = vi.fn();
    render(
      <BookIntentSurvey
        bookTitle="Великий Гэтсби"
        sourceGroup="unknown"
        onCreateTierList={onCreateTierList}
      />,
    );

    await user.click(
      await screen.findByRole("button", { name: /скачать книгу/i }),
    );

    expect(
      screen.getByText(/не хранит и не раздаёт файлы книг/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/бесплатно/i)).toBeInTheDocument();
    expect(screen.getByText(/полностью бесплатно/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /к книге/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /создать свой тир-лист/i }),
    ).toBeInTheDocument();
    expect(mockApiTrackEvent).toHaveBeenCalledWith(
      "intent_survey_answered",
      expect.objectContaining({ intent: "download", sourceGroup: "unknown" }),
      expect.any(String),
    );

    await user.click(
      screen.getByRole("button", { name: /создать свой тир-лист/i }),
    );
    expect(onCreateTierList).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: /к книге/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("для цели покупки использует отдельный заголовок ответа", async () => {
    const user = userEvent.setup();
    renderSurvey();

    await user.click(
      await screen.findByRole("button", { name: /найти, где купить/i }),
    );

    expect(
      screen.getByRole("heading", { name: "Купить? Не, не слышали..." }),
    ).toBeInTheDocument();
  });

  it("после просмотра ответа можно вернуться к вариантам и выбрать другой", async () => {
    const user = userEvent.setup();
    renderSurvey();

    await user.click(
      await screen.findByRole("button", { name: /скачать книгу/i }),
    );
    await user.click(screen.getByRole("button", { name: /к вариантам/i }));
    await user.click(screen.getByRole("button", { name: /читать онлайн/i }));

    expect(
      screen.getByText(/полного текста и онлайн-читалки у нас нет/i),
    ).toBeInTheDocument();
    expect(mockApiTrackEvent).toHaveBeenCalledWith(
      "intent_survey_answered",
      expect.objectContaining({ intent: "read_online" }),
      expect.any(String),
    );
  });

  it("для цели чтения онлайн показывает возможность вести тир-лист будущего чтения", async () => {
    const user = userEvent.setup();
    renderSurvey();

    await user.click(
      await screen.findByRole("button", { name: /читать онлайн/i }),
    );

    expect(
      screen.getByText(/полного текста и онлайн-читалки у нас нет/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/тир-листы без ограничения по количеству/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /создать свой тир-лист/i }),
    ).toBeInTheDocument();
  });

  it("закрытие без ответа учитывает отказ и не показывает окно повторно 30 дней", async () => {
    const user = userEvent.setup();
    const firstRender = renderSurvey();

    await user.click(
      await screen.findByRole("button", { name: "Закрыть опрос" }),
    );

    await waitFor(() => {
      expect(mockApiTrackEvent).toHaveBeenCalledWith(
        "intent_survey_dismissed",
        expect.objectContaining({
          sourceGroup: "search",
          surveyInstanceId: expect.any(String),
        }),
        expect.any(String),
      );
    });
    firstRender.unmount();
    renderSurvey();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("после ответа не показывает опрос повторно", async () => {
    const user = userEvent.setup();
    const firstRender = renderSurvey();

    await user.click(await screen.findByRole("button", { name: /другое/i }));
    firstRender.unmount();
    renderSurvey();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockApiTrackEvent).not.toHaveBeenCalledWith(
      "intent_survey_dismissed",
      expect.anything(),
      expect.anything(),
    );
  });

  it("закрывается по Escape", async () => {
    renderSurvey();
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(mockApiTrackEvent).toHaveBeenCalledWith(
      "intent_survey_dismissed",
      expect.objectContaining({ sourceGroup: "search" }),
      expect.any(String),
    );
  });
});
