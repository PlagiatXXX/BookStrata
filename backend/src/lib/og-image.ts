// backend/src/lib/og-image.ts
// Best-effort генератор OG-изображения (1200×630 WebP) из URL обложки книги.
// Ошибки сети/формата не прерывают сохранение/публикацию книги — возвращается null.
import { safeFetchToBuffer } from "./safe-fetch.js";
import { uploadOgFromBuffer } from "./upload.js";
import { createLogger } from "./logger.js";

const logger = createLogger("OgImage", { color: "yellow" });
const DEFAULT_COVER = "/images/books/default-cover.jpg";

export async function generateBookOgFromUrl(
  coverUrl: string,
): Promise<string | null> {
  const trimmed = coverUrl.trim();
  if (
    !trimmed ||
    trimmed === DEFAULT_COVER ||
    trimmed.includes("encrypted-tbn0.gstatic.com") ||
    (!trimmed.startsWith("https://") && !trimmed.startsWith("http://"))
  ) {
    return null;
  }

  try {
    const { buffer, contentType } = await safeFetchToBuffer(trimmed, {
      allowHttp: true,
      allowRedirects: true,
      timeoutMs: 8_000,
      maxBytes: 10 * 1024 * 1024,
      headers: { "User-Agent": "BookStrata/1.0 OgGenerator" },
    });
    if (contentType && !contentType.startsWith("image/")) {
      return null;
    }
    const uploaded = await uploadOgFromBuffer(
      buffer,
      "tiermaker-pro/book-covers-og",
    );
    return uploaded?.url ?? null;
  } catch (err) {
    logger.warn(
      `Не удалось сгенерировать OG-изображение для "${trimmed}": ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
    return null;
  }
}
