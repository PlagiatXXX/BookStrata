/// <reference types="vitest/globals" />

import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { ProfileRecentPicks } from "./ProfileRecentPicks"

const picks = [
  {
    tierListId: "tl-1",
    tierListTitle: "Топ фэнтези",
    bookTitle: "Властелин колец",
    bookAuthor: "Дж. Р. Р. Толкин",
  },
]

describe("ProfileRecentPicks", () => {
  it("показывает реальное название тир-листа, книгу и автора", () => {
    const onOpen = vi.fn()
    render(<ProfileRecentPicks picks={picks} onOpen={onOpen} />)

    expect(screen.getByRole("region", { name: "Недавние оценки S-ранга" })).toBeInTheDocument()
    expect(screen.getByText(/Властелин колец · Дж. Р. Р. Толкин/)).toBeInTheDocument()
    expect(screen.getByText("Топ фэнтези")).toBeInTheDocument()
    expect(screen.getByText("ЛУЧШИЕ ОЦЕНКИ")).toBeInTheDocument()
    expect(screen.queryByText("TOP PICKS")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /Властелин колец/ }))
    expect(onOpen).toHaveBeenCalledWith("tl-1")
  })

  it("показывает пустое состояние, если S-рангов нет", () => {
    render(<ProfileRecentPicks picks={[]} onOpen={vi.fn()} />)

    expect(screen.getByText(/Пока нет оценок S-ранга/)).toBeInTheDocument()
  })

  it("показывает заглушки во время загрузки", () => {
    render(<ProfileRecentPicks picks={[]} isLoading onOpen={vi.fn()} />)

    expect(screen.getByText("Недавние оценки S-ранга")).toBeInTheDocument()
    expect(screen.queryByText(/Пока нет оценок S-ранга/)).not.toBeInTheDocument()
  })
})
