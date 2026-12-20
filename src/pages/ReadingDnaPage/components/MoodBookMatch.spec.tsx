import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { MoodBookMatch } from "./MoodBookMatch";
import { BookshelfContext } from "@/contexts/bookshelf.context";
import * as matchApi from "@/lib/matchApi";
import * as flyModule from "@/lib/flyToShelf";

vi.mock("@/lib/flyToShelf", () => ({ flyToShelf: vi.fn() }));
vi.mock("@/lib/matchApi", () => ({
  getMatchedBooks: vi.fn(),
  matchedBooksKey: (...args: unknown[]) => ["bm", ...args],
}));

const toggleStatus = vi.fn();
const renderWith = (preset: "epic" | "road" | "reset") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <BookshelfContext.Provider value={{
          shelf: {}, slugShelf: {}, isLoading: false, totalCount: 0,
          toggleStatus, removeFromShelf: vi.fn(), updateStatus: vi.fn(),
        } as never}>
          <MoodBookMatch
            axes={{ storyFocus: 78, emotionalWeight: 58, pace: 54, darkness: 50, scope: 100, complexity: 40 }}
            preset={preset}
            theme="dark"
          />
        </BookshelfContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe("MoodBookMatch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(matchApi.getMatchedBooks).mockResolvedValue([
      { id: 1, slug: "ostrie", title: "Острие бритвы", author: "Моэм", coverImageUrl: "/c.jpg", score: 92 },
    ]);
  });

  it("передаёт в getMatchedBooks оси с применённым пресетом и лимит 3", async () => {
    renderWith("road");
    await waitFor(() => expect(matchApi.getMatchedBooks).toHaveBeenCalled());
    const [mood, limit] = vi.mocked(matchApi.getMatchedBooks).mock.calls[0];
    expect(limit).toBe(3);
    expect(mood).toMatchObject({ pace: 74, storyFocus: 93, complexity: 25, scope: 90 });
  });

  it("«+ На полку» добавляет книгу и запускает flyToShelf с обложкой", async () => {
    renderWith("epic");
    const btn = await screen.findByRole("button", { name: /На полку/i });
    fireEvent.click(btn);
    expect(toggleStatus).toHaveBeenCalledWith(
      "1", "want_to_read",
      expect.objectContaining({ title: "Острие бритвы", slug: "ostrie" }),
      { source: "reading_dna" },
    );
    expect(flyModule.flyToShelf).toHaveBeenCalled();
  });

  it("показывает подпись из осей, если жанра нет", async () => {
    renderWith("epic");
    expect(await screen.findByText("Острие бритвы")).toBeInTheDocument();
    expect(screen.getByText(/Моэм/)).toBeInTheDocument();
  });
});
