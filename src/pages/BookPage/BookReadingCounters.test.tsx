import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BookReadingCounters } from "./BookReadingCounters";

describe("BookReadingCounters", () => {
  it("показывает счётчики «хотят / читают / прочли» без кнопок статуса", () => {
    render(
      <BookReadingCounters counts={{ wantToRead: 3, reading: 2, read: 7 }} />,
    );

    expect(screen.getByLabelText("Отметки читателей")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("хотят")).toBeInTheDocument();
    expect(screen.getByText("читают")).toBeInTheDocument();
    expect(screen.getByText("прочли")).toBeInTheDocument();
    // Управления статусом тут нет: за него отвечает кнопка полки в герое
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("подставляет нули, если счётчиков нет", () => {
    render(<BookReadingCounters counts={null} />);
    expect(screen.getAllByText("0")).toHaveLength(3);
  });

  it("не уходит в отрицательные значения", () => {
    render(
      <BookReadingCounters counts={{ wantToRead: -5, reading: 0, read: 1 }} />,
    );
    expect(screen.getAllByText("0")).toHaveLength(2);
  });

  it("отдаёт скринридеру осмысленные подписи", () => {
    render(
      <BookReadingCounters counts={{ wantToRead: 12, reading: 1, read: 4 }} />,
    );
    expect(screen.getByText("хотят прочитать")).toBeInTheDocument();
    expect(screen.getByText("читают сейчас")).toBeInTheDocument();
  });
});
