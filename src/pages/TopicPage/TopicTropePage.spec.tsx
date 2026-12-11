import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TopicTropePage from "./TopicTropePage";

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }));
vi.mock("@/components/SEO/SEOHead", () => ({
  SEOHead: () => null,
}));
vi.mock("@/layouts/DashboardLayout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import { api } from "@/lib/api-client";
import type { TopicBook } from "@/types/topic";

let nextId = 0;
const book = (slug: string): TopicBook => ({
  id: ++nextId,
  slug,
  title: `Книга ${slug}`,
  author: "Автор",
  authorRef: null,
  series: null,
  coverImageUrl: "",
  publishedYear: 2020,
  tags: [],
  editorialRating: 8,
  collectionsCount: 1,
  mood: null,
  stats: { votes: 3, overall: 8.5, stddev: 1, histogram: [1, 1, 1, 0, 0], readers: 0, shelved: 0, dropped: 0 },
});

const ROMANTASY_SLUGS = [
  "na-krylyah-krovi-brayar-boleyn",
  "oniksovyy-shtorm-rebekka-yarros",
  "pevchaya-ptitsa-i-kamennoe-serdtse-karissa-brodben",
  "rytsar-i-motylek-reychel-gillig",
  "shit-vorobyev-devni-perri",
  "alhimizirovannye-senlinyu",
];

function renderPage(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/topics/:slug/:trope" element={<TopicTropePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.get).mockResolvedValue({
    data: [],
    meta: { totalItems: 0 },
    books: ROMANTASY_SLUGS.map(book),
    insights: { topBookIds: [], controversialId: null, underratedId: null, mostDroppedId: null, authors: [], totalVotes: 0 },
    stats: { collections: 3, books: 76 },
  });
});

describe("TopicTropePage", () => {
  it("троп с ≥6 книгами (ромфант) — показывает книги тропа", async () => {
    renderPage("/topics/romance/romantasy");
    expect(await screen.findByRole("heading", { name: "Ромфант" })).toBeInTheDocument();
    expect(screen.getByText("Книга oniksovyy-shtorm-rebekka-yarros")).toBeInTheDocument();
  });

  it("троп с <6 книг (второй шанс — одна книга) — NotFound", async () => {
    renderPage("/topics/romance/second-chance");
    expect(
      await screen.findByRole("heading", { name: "Страница не найдена" }),
    ).toBeInTheDocument();
  });

  it("неизвестный троп — NotFound", async () => {
    renderPage("/topics/romance/no-such-trope");
    expect(
      await screen.findByRole("heading", { name: "Страница не найдена" }),
    ).toBeInTheDocument();
  });
});
