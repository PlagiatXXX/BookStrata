import { test, expect } from "@playwright/test";

const seriesList = {
  items: [
    {
      id: 1,
      name: "Хроники длинного волшебного путешествия",
      slug: "long-fantasy-cycle",
      description: "Большой цикл для проверки ширины карточек на небольших экранах.",
      coverImageUrl: null,
      authorId: 21,
      author: { id: 21, name: "Автор с длинным именем", slug: "long-author-name" },
      booksCount: 8,
      previewCovers: [],
      avgRating: 9.1,
      yearRange: { from: 1997, to: 2026 },
      genres: ["Фэнтези", "Научная фантастика"],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
  total: 100,
  page: 1,
  limit: 48,
  availableGenres: ["Фэнтези", "Научная фантастика"],
};

const viewports = [
  { name: "narrow-mobile-320", width: 320, height: 568 },
  { name: "mobile-375", width: 375, height: 667 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-412", width: 412, height: 915 },
  { name: "desktop-1440", width: 1440, height: 900 },
] as const;

for (const viewport of viewports) {
  test(`series catalog has no horizontal overflow at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.route("**/api/series**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(seriesList) }),
    );

    await page.goto("/series", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Книжные циклы и серии книг" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Хроники длинного волшебного путешествия" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Пагинация циклов" })).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(dimensions.documentWidth, `document exceeds viewport: ${JSON.stringify(dimensions)}`).toBeLessThanOrEqual(
      dimensions.viewportWidth,
    );
  });
}
