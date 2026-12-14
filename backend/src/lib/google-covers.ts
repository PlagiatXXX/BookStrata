// backend/src/lib/google-covers.ts
// Управление размером рендера обложек Google Books.
//
// imageLinks.thumbnail в Google Books API — это URL с zoom=1, то есть 128px.
// В интерфейсе обложка показывается шириной ~390px, поэтому миниатюру
// приходится растягивать (мыло). zoom=0 отдаёт максимальный доступный
// рендер (на практике 575–2000px) без обрезки: пропорции совпадают с zoom=1.
//
// Модуль намеренно не импортирует ничего из modules/, чтобы image-proxy
// мог использовать degradeGoogleCoverUrl без циклической зависимости.

/** Хосты, у которых параметр zoom управляет размером рендера обложки. */
const GOOGLE_COVER_HOSTS = ["books.google.com", "books.googleusercontent.com"];

function isGoogleCoverHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return GOOGLE_COVER_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

/**
 * Переключает размер рендера Google Books на заданный.
 * Остальные параметры и фрагмент сохраняются.
 * Не-Google URL и невалидные строки возвращаются как есть.
 */
function withGoogleZoom(
  url: string | null | undefined,
  zoom: string,
): string | null {
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    // Локальные пути и мусорные значения не трогаем
    return url;
  }

  if (!isGoogleCoverHost(parsed.hostname)) return url;

  parsed.searchParams.set("zoom", zoom);
  return parsed.toString();
}

/**
 * Просит у Google максимальный размер обложки (zoom=0).
 * Используется перед конвертацией в наш CDN, иначе в S3 попадёт
 * 128-пиксельная миниатюра, растянутая до 390px в интерфейсе.
 */
export function upgradeGoogleCoverUrl(
  url: string | null | undefined,
): string | null {
  return withGoogleZoom(url, "0");
}

/**
 * Возвращает размер по умолчанию (zoom=1).
 * Fallback: у части книг максимальный рендер недоступен и Google
 * отвечает ошибкой — тогда пробуем исходную миниатюру.
 */
export function degradeGoogleCoverUrl(
  url: string | null | undefined,
): string | null {
  return withGoogleZoom(url, "1");
}
