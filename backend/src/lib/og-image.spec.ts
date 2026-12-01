import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  safeFetchToBuffer: vi.fn(),
  uploadOgFromBuffer: vi.fn(),
}));

vi.mock("./safe-fetch.js", () => ({
  safeFetchToBuffer: mocks.safeFetchToBuffer,
}));

vi.mock("./upload.js", () => ({
  uploadOgFromBuffer: mocks.uploadOgFromBuffer,
}));

vi.mock("./logger.js", () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

import { generateBookOgFromUrl } from "./og-image.js";

describe("generateBookOgFromUrl", () => {
  beforeEach(() => {
    mocks.safeFetchToBuffer.mockReset();
    mocks.uploadOgFromBuffer.mockReset();
  });

  it("пропускает пустые URL, относительные пути, default-cover и encrypted-tbn0 без сетевых запросов", async () => {
    expect(await generateBookOgFromUrl("")).toBeNull();
    expect(await generateBookOgFromUrl("/images/books/default-cover.jpg")).toBeNull();
    expect(await generateBookOgFromUrl("/uploads/cover.webp")).toBeNull();
    expect(
      await generateBookOgFromUrl("https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9Gc123"),
    ).toBeNull();
    expect(mocks.safeFetchToBuffer).not.toHaveBeenCalled();
  });

  it("скачивает валидную обложку и загружает сгенерированный OG-вариант", async () => {
    const imgBuf = Buffer.from("fake-image");
    mocks.safeFetchToBuffer.mockResolvedValueOnce({
      buffer: imgBuf,
      contentType: "image/webp",
    });
    mocks.uploadOgFromBuffer.mockResolvedValueOnce({
      url: "https://bookstrata.ru/img/tiermaker-pro/book-covers-og/new.webp",
      publicId: "tiermaker-pro/book-covers-og/new.webp",
    });

    const result = await generateBookOgFromUrl(
      "https://bookstrata.ru/img/tiermaker-pro/book-covers/src.webp",
    );

    expect(result).toBe(
      "https://bookstrata.ru/img/tiermaker-pro/book-covers-og/new.webp",
    );
    expect(mocks.uploadOgFromBuffer).toHaveBeenCalledWith(
      imgBuf,
      "tiermaker-pro/book-covers-og",
    );
  });

  it("возвращает null и не падает при не-image contentType или сетевой ошибке", async () => {
    mocks.safeFetchToBuffer.mockResolvedValueOnce({
      buffer: Buffer.from("<html>"),
      contentType: "text/html",
    });
    expect(await generateBookOgFromUrl("https://example.com/page")).toBeNull();
    expect(mocks.uploadOgFromBuffer).not.toHaveBeenCalled();

    mocks.safeFetchToBuffer.mockRejectedValueOnce(new Error("ETIMEDOUT"));
    expect(await generateBookOgFromUrl("https://example.com/slow.jpg")).toBeNull();
  });
});
