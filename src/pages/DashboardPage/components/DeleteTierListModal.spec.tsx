import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { DeleteTierListModal } from "./DeleteTierListModal";

describe("DeleteTierListModal", () => {
  it("сохраняет модалку видимой и показывает pending, пока удаление не завершено", () => {
    const onDelete = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <DeleteTierListModal
        isOpen={true}
        onClose={onClose}
        onDelete={onDelete}
        tierListTitle="Лучшие книги года"
        isPending={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    expect(onDelete).toHaveBeenCalledTimes(1);

    rerender(
      <DeleteTierListModal
        isOpen={true}
        onClose={onClose}
        onDelete={onDelete}
        tierListTitle="Лучшие книги года"
        isPending={true}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Удаление..." })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Удалить тир-лист" })).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });
});
