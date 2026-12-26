import "fake-indexeddb/auto";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearEditorCopies, readEditorCopy, writeEditorCopy } from "@/lib/editorialRecovery";
import { draftFixture } from "../editorial/fixtures.test-utils";
import { useEditorialRecovery } from "./useEditorialRecovery";

const changes = { payload: draftFixture().payload, expectedVersion: 1 };
afterEach(async () => {
  vi.unstubAllGlobals();
  await clearEditorCopies(1);
  await clearEditorCopies(2);
});

describe("Аварийная копия", () => {
  it("отказ во второй вкладке оставляет копию первой вкладки той же книги", async () => {
    function open() {
      return renderHook(({ value }) => useEditorialRecovery(1, 10, value), {
        initialProps: { value: null as typeof changes | null },
      });
    }
    const first = open();
    const second = open();
    await waitFor(() => expect(first.result.current.ready && second.result.current.ready).toBe(true));
    first.rerender({ value: changes });
    second.rerender({ value: { ...changes, payload: { ...changes.payload, book: { title: "Другая правка" } } } });
    await act(() => second.result.current.clear());
    expect((await readEditorCopy(1, 10))?.payload.book.title).toBe("Каштанка");
  });

  it("переживает закрытие формы, восстанавливается по выбору, очищается после сохранения", async () => {
    const hook = renderHook(() => useEditorialRecovery(1, 10, null));
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    await writeEditorCopy(1, 10, changes);
    hook.unmount();
    const { result } = renderHook(() => useEditorialRecovery(1, 10, null));
    await waitFor(() => expect(result.current.copy?.expectedVersion).toBe(1));
    expect(result.current.copy?.payload).toEqual(changes.payload);
    expect(result.current.copy?.savedAt).toBeGreaterThan(0);
    await act(() => result.current.clear());
    expect(await readEditorCopy(1, 10)).toBeUndefined();
  });

  it("не смешивает книги и аккаунты, удаляет все копии редактора вместе с ожидающими записями", async () => {
    await writeEditorCopy(1, 10, changes);
    await writeEditorCopy(2, 10, { ...changes, expectedVersion: 4 });
    const pending = writeEditorCopy(1, 11, changes);
    await clearEditorCopies(1);
    await pending;
    expect(await readEditorCopy(1, 10)).toBeUndefined();
    expect(await readEditorCopy(1, 11)).toBeUndefined();
    expect((await readEditorCopy(2, 10))?.expectedVersion).toBe(4);
  });

  it("сохраняет ввод на устройстве и не воскрешает копию после отказа", async () => {
    const { result, rerender } = renderHook(({ value }) => useEditorialRecovery(1, 10, value), {
      initialProps: { value: null as typeof changes | null },
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    rerender({ value: changes });
    await waitFor(async () => expect((await readEditorCopy(1, 10))?.payload).toEqual(changes.payload));
    await act(() => result.current.clear());
    expect(await readEditorCopy(1, 10)).toBeUndefined();
  });

  it("при недоступном IndexedDB разрешает работу с сервером и показывает предупреждение", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const { result } = renderHook(() => useEditorialRecovery(1, 10, null));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.unavailable).toBe(true);
    expect(result.current.copy).toBeUndefined();
  });
});
