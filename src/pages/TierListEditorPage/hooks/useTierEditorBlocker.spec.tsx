/// <reference types="vitest/globals" />

import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useTierEditorBlocker } from "./useTierEditorBlocker";
import { ApiRequestError } from "@/lib/api-client";

const mockBlocker = {
  state: "blocked" as "blocked" | "unblocked" | "proceeding",
  location: { pathname: "/templates", search: "?tab=all", hash: "" },
  proceed: vi.fn(),
  reset: vi.fn(),
};

vi.mock("react-router-dom", () => ({
  useBlocker: vi.fn(() => mockBlocker),
}));

describe("useTierEditorBlocker", () => {
  const mockSetShowUnsavedModal = vi.fn();
  const mockSetIgnoreUnsavedBlocker = vi.fn();
  const mockSetDeletedTierIds = vi.fn();
  const mockSetIsSavingBeforeLeave = vi.fn();
  const mockNavigate = vi.fn();
  const mockLogger = { error: vi.fn() };
  const mockSileo = { error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    mockBlocker.state = "blocked";
  });

  it("после успешного сохранения закрывает модалку, отключает блокер и выполняет переход после разблокировки", async () => {
    const forceSave = vi.fn().mockResolvedValue(true);
    let ignoreUnsavedBlocker = false;

    const { result, rerender } = renderHook(
      ({ ignore }: { ignore: boolean }) =>
        useTierEditorBlocker({
          isReadOnly: false,
          ignoreUnsavedBlocker: ignore,
          hasUnsavedChanges: true,
          saveStatus: "idle",
          isUpdatingBook: false,
          setShowUnsavedModal: mockSetShowUnsavedModal,
          setIgnoreUnsavedBlocker: mockSetIgnoreUnsavedBlocker,
          setDeletedTierIds: mockSetDeletedTierIds,
          setIsSavingBeforeLeave: mockSetIsSavingBeforeLeave,
          forceSave,
          navigate: mockNavigate,
          logger: mockLogger,
          sileo: mockSileo,
        }),
      { initialProps: { ignore: ignoreUnsavedBlocker } },
    );

    await act(async () => {
      await result.current.handleSaveBeforeLeave();
    });

    expect(forceSave).toHaveBeenCalledTimes(1);
    expect(mockSetShowUnsavedModal).toHaveBeenCalledWith(false);
    expect(mockSetIgnoreUnsavedBlocker).toHaveBeenCalledWith(true);
    expect(mockBlocker.reset).toHaveBeenCalledTimes(1);
    // Навигация не вызывается до ререндера с ignoreUnsavedBlocker = true и разблокированным blocker
    expect(mockNavigate).not.toHaveBeenCalled();

    // Имитируем следующий рендер: ignoreUnsavedBlocker = true, blocker больше не blocked
    ignoreUnsavedBlocker = true;
    mockBlocker.state = "unblocked";
    rerender({ ignore: ignoreUnsavedBlocker });

    expect(mockNavigate).toHaveBeenCalledWith("/templates?tab=all");
  });

  it("не закрывает модалку и не уходит со страницы, если forceSave вернул false", async () => {
    const forceSave = vi.fn().mockResolvedValue(false);

    const { result } = renderHook(() =>
      useTierEditorBlocker({
        isReadOnly: false,
        ignoreUnsavedBlocker: false,
        hasUnsavedChanges: true,
        saveStatus: "idle",
        isUpdatingBook: false,
        setShowUnsavedModal: mockSetShowUnsavedModal,
        setIgnoreUnsavedBlocker: mockSetIgnoreUnsavedBlocker,
        setDeletedTierIds: mockSetDeletedTierIds,
        setIsSavingBeforeLeave: mockSetIsSavingBeforeLeave,
        forceSave,
        navigate: mockNavigate,
        logger: mockLogger,
        sileo: mockSileo,
      }),
    );

    await act(async () => {
      await result.current.handleSaveBeforeLeave();
    });

    expect(mockSetShowUnsavedModal).not.toHaveBeenCalledWith(false);
    expect(mockSetIgnoreUnsavedBlocker).not.toHaveBeenCalledWith(true);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("показывает текст ошибки API и предлагает обновить страницу", async () => {
    const forceSave = vi.fn().mockRejectedValue(
      new ApiRequestError(
        "VALIDATION_ERROR",
        "Книги в каталоге объединены. Обновите страницу перед сохранением.",
        400,
      ),
    );

    const { result } = renderHook(() =>
      useTierEditorBlocker({
        isReadOnly: false,
        ignoreUnsavedBlocker: false,
        hasUnsavedChanges: true,
        saveStatus: "idle",
        isUpdatingBook: false,
        setShowUnsavedModal: mockSetShowUnsavedModal,
        setIgnoreUnsavedBlocker: mockSetIgnoreUnsavedBlocker,
        setDeletedTierIds: mockSetDeletedTierIds,
        setIsSavingBeforeLeave: mockSetIsSavingBeforeLeave,
        forceSave,
        navigate: mockNavigate,
        logger: mockLogger,
        sileo: mockSileo,
      }),
    );

    await act(async () => {
      await result.current.handleSaveBeforeLeave();
    });

    expect(mockSileo.error).toHaveBeenCalledWith(expect.objectContaining({
      title: "Не удалось сохранить",
      description: "Книги в каталоге объединены. Обновите страницу перед сохранением.",
      button: expect.objectContaining({ title: "Обновить" }),
    }));
  });
});
