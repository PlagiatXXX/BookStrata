import { fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookshelfProvider } from "@/contexts/BookshelfContext";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { YM_GOALS } from "@/lib/ym-goals";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntentSurveyCard } from "./IntentSurveyCard";

const answerActive = vi.fn();
const dismissActive = vi.fn();

vi.mock("@/prompts/PromptProvider", () => ({
  usePromptOrchestrator: () => ({
    activePrompt: { id: "intent_survey", instanceId: "test-instance" },
    answerActive,
    dismissActive,
    openNow: vi.fn(),
  }),
}));

let authenticated = false;
vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ isAuthenticated: authenticated }),
}));
vi.mock("@/lib/analyticsApi", () => ({ apiTrackEvent: vi.fn() }));
vi.mock("@/lib/shelfApi", () => ({
  fetchShelf: vi.fn().mockResolvedValue([{}, {}]),
  apiSetShelfStatus: vi.fn(),
  apiRemoveShelfStatus: vi.fn(),
  apiRemoveShelfBooks: vi.fn(),
  apiImportShelf: vi.fn(),
}));

const book = { title: "Великий Гэтсби", slug: "gatsby" };
const createTierList = vi.fn();
function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <StrictMode>
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <BookshelfProvider>
            <IntentSurveyCard bookId="5" bookData={book} onCreateTierList={createTierList} />
          </BookshelfProvider>
        </QueryClientProvider>
      </MemoryRouter>
    </StrictMode>,
  );
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const events = () => vi.mocked(apiTrackEvent).mock.calls.map(([event]) => event);

describe("IntentSurveyCard", () => {
  beforeEach(() => {
    authenticated = false;
    vi.clearAllMocks();
    localStorage.clear();
    const ymSpy = vi.fn();
    window.ym = ymSpy;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.ym;
    localStorage.clear();
  });

  it("renders an accessible non-modal region", () => {
    renderCard();
    expect(
      screen.getByRole("region", { name: /не будем гадать/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not lock body scroll", () => {
    renderCard();
    expect(document.documentElement.style.overflow).not.toBe("hidden");
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("lists all intent options and reports the answer", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /скачать книгу/i }));
    expect(answerActive).toHaveBeenCalledWith({ intent: "download" });
    expect(screen.getByText(/bookstrata не хранит/i)).toBeInTheDocument();
  });

  it("closes through the orchestrator", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /закрыть опрос/i }));
    expect(dismissActive).toHaveBeenCalledTimes(1);
  });

  it("closes the answered card via «К книге»", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /узнать о книге/i }));
    fireEvent.click(screen.getByRole("button", { name: /к книге/i }));
    expect(dismissActive).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["Скачать книгу", "download"],
    ["Читать онлайн", "read_online"],
  ])("%s: сохраняет один раз и ведёт на полку", (label, intent) => {
    renderCard();
    click(label);
    const meta = { surveyInstanceId: "test-instance", bookId: "5", intent };
    expect(answerActive).toHaveBeenCalledWith({ intent });
    expect(apiTrackEvent).toHaveBeenCalledWith("intent_shelf_shown", { ...meta, alreadyOnShelf: false });
    expect(screen.queryByText(/создать свой тир-лист/i)).not.toBeInTheDocument();
    expect(screen.getByText(/без регистрации/i)).toBeInTheDocument();
    expect(window.ym).not.toHaveBeenCalled();
    const button = screen.getByRole("button", { name: "Хочу прочитать" });
    fireEvent.click(button);
    // Кнопка заменяется подтверждением — повторно сохранить из карточки нельзя.
    expect(screen.queryByRole("button", { name: "Хочу прочитать" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("В планах на этом устройстве");
    expect(JSON.parse(localStorage.getItem("bs-shelf")!)).toEqual({ 5: "want_to_read" });
    expect(JSON.parse(localStorage.getItem("bs-shelf-meta")!)).toEqual({ 5: book });
    expect(events()).toEqual(["intent_shelf_shown", "intent_shelf_requested", "shelf_book_added", "intent_shelf_saved"]);
    expect(apiTrackEvent).toHaveBeenCalledWith("shelf_book_added", {
      bookId: "5", status: "want_to_read", source: "reading_intent",
    });
    expect(apiTrackEvent).toHaveBeenLastCalledWith("intent_shelf_saved", meta);
    expect(window.ym).toHaveBeenCalledTimes(1);
    expect(window.ym).toHaveBeenCalledWith(109755750, "reachGoal", YM_GOALS.SHELF_ADD);
    const link = screen.getByRole("link", { name: "Открыть полку" });
    expect(link).toHaveAttribute("href", "/shelf");
    fireEvent.click(link);
    expect(dismissActive).toHaveBeenCalledOnce();
    expect(createTierList).not.toHaveBeenCalled();
  });

  it.each([
    ["5", "read", "Прочитано"],
    ["5", "reading", "Читаю"],
    ["5", "want_to_read", "В планах"],
    ["5", "anhol", "Анхол"],
    ["collection-7", "reading", "Читаю"],
  ])("не заменяет %s: %s (ID или slug)", (key, status, label) => {
    const initial = JSON.stringify({ [key]: status });
    localStorage.setItem("bs-shelf", initial);
    localStorage.setItem("bs-shelf-meta", JSON.stringify({ [key]: book }));
    renderCard();
    click("Читать онлайн");
    expect(screen.getByRole("status")).toHaveTextContent(label);
    expect(screen.queryByRole("button", { name: "Хочу прочитать" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Открыть полку" })).toBeInTheDocument();
    expect(events()).toEqual(["intent_shelf_shown"]);
    expect(apiTrackEvent).toHaveBeenCalledWith("intent_shelf_shown", expect.objectContaining({ alreadyOnShelf: true }));
    expect(window.ym).not.toHaveBeenCalled();
    expect(localStorage.getItem("bs-shelf")).toBe(initial);
  });

  it.each(["bs-shelf", "bs-shelf-meta"])("ошибка записи %s: откат и повтор", (key) => {
    renderCard();
    click("Скачать книгу");
    const write = localStorage.setItem;
    const spy = vi.spyOn(localStorage, "setItem").mockImplementation(function (this: Storage, k, v) {
      if (k === key) throw new DOMException("QuotaExceededError");
      write.call(this, k, v);
    });
    click("Хочу прочитать");
    expect(screen.getByRole("alert")).toHaveTextContent("Не удалось сохранить");
    expect(localStorage.getItem("bs-shelf")).toBe("{}");
    expect(localStorage.getItem("bs-shelf-meta")).toBe("{}");
    expect(events()).toEqual(["intent_shelf_shown", "intent_shelf_requested", "intent_shelf_error"]);
    expect(window.ym).not.toHaveBeenCalled();
    spy.mockRestore();
    click("Повторить");
    expect(screen.getByRole("status")).toHaveTextContent("В планах");
    expect(window.ym).toHaveBeenCalledOnce();
    expect(events().filter((e) => e === "intent_shelf_saved")).toHaveLength(1);
  });

  it("не выдаёт ошибку доступа к хранилищу за успех", () => {
    renderCard();
    click("Читать онлайн");
    const spy = vi.spyOn(localStorage, "getItem").mockImplementation(() => {
      throw new DOMException("SecurityError");
    });
    click("Хочу прочитать");
    spy.mockRestore();
    expect(screen.getByRole("alert")).toHaveTextContent("Не удалось сохранить");
    expect(events()).not.toContain("intent_shelf_saved");
    expect(window.ym).not.toHaveBeenCalled();
  });

  it("не затирает статус из другой вкладки", () => {
    renderCard();
    click("Скачать книгу");
    localStorage.setItem("bs-shelf", '{"5":"read"}');
    click("Хочу прочитать");
    expect(screen.getByRole("alert")).toHaveTextContent("Обновите страницу");
    expect(localStorage.getItem("bs-shelf")).toBe('{"5":"read"}');
    expect(window.ym).not.toHaveBeenCalled();
    expect(events()).not.toContain("intent_shelf_saved");
  });

  it("не предлагает гостевую запись при входе в аккаунт", () => {
    authenticated = true;
    renderCard();
    click("Читать онлайн");
    expect(screen.queryByText(/без регистрации/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Открыть полку" })).toBeInTheDocument();
    expect(events()).toEqual([]);
    expect(localStorage.getItem("bs-shelf")).toBeNull();
  });

  it("возврат к вариантам и Escape не сохраняют книгу", () => {
    renderCard();
    click("Читать онлайн");
    click("К вариантам");
    expect(screen.getByText("Скачать книгу")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(dismissActive).toHaveBeenCalledOnce();
    expect(events()).toEqual(["intent_shelf_shown"]);
  });

  it.each([/слушать аудиокнигу/i, /где купить/i, /узнать о книге/i, /почитать мнения/i, /другое/i])(
    "%s: по-прежнему открывает тир-листы", (label) => {
      renderCard();
      click(label);
      click("Создать свой тир-лист");
      expect(createTierList).toHaveBeenCalledOnce();
      expect(events()).toEqual([]);
    },
  );
});
