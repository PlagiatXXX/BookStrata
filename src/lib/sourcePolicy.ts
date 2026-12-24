// src/lib/sourcePolicy.ts
// Какие источники можно публиковать (§2.3). Wikipedia, Goodreads, LiveLib,
// ЛитРес, Яндекс Книги, MyBook и магазины допустимы для исследования, но
// ссылки на них в публичных источниках рубрики не показываем; пиратские
// библиотеки исключены полностью. Магазины для покупки в лонгрид не идут.

interface BannedHost {
  /** Подстрока хоста или домена, по которой узнаём площадку */
  match: string;
  /** Как назвать площадку в сообщении редактору */
  label: string;
  /** Имя площадки для промптов и подсказок (по умолчанию — label) */
  promptLabel?: string;
}

const BANNED_HOSTS: BannedHost[] = [
  { match: "wikipedia.org", label: "Wikipedia" },
  { match: "goodreads.com", label: "Goodreads" },
  { match: "livelib.", label: "LiveLib" },
  { match: "litres.", label: "ЛитРес" },
  { match: "books.yandex.", label: "Яндекс Книги" },
  { match: "mybook.", label: "MyBook" },
  { match: "thestorygraph.com", label: "The StoryGraph" },
  { match: "amazon.", label: "Amazon" },
  { match: "ozon.", label: "Ozon" },
  { match: "wildberries.", label: "Wildberries" },
  { match: "market.yandex.", label: "Яндекс Маркет" },
  { match: "labirint.", label: "Лабиринт" },
  { match: "chitai-gorod.", label: "Читай-город" },
  { match: "book24.", label: "Book24" },
  { match: "flibusta.", label: "пиратская библиотека", promptLabel: "Flibusta" },
  { match: "libgen.", label: "пиратская библиотека", promptLabel: "LibGen" },
  { match: "royallib.", label: "пиратская библиотека", promptLabel: "Royallib" },
  { match: "litmir.", label: "пиратская библиотека", promptLabel: "LitMir" },
];

/**
 * Названия площадок из запрещённого списка — для промптов и подсказок
 * редактору. Держим рядом со списком, чтобы не расходились.
 */
export const BANNED_SOURCE_LABELS: readonly string[] = [
  ...new Set(BANNED_HOSTS.map((item) => item.promptLabel ?? item.label)),
];

/** Хост ссылки без www, в нижнем регистре; null — ссылка не разобрана */
export function sourceHost(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    return host.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Проблема с площадкой источника: сообщение редактору или null, если
 * ссылку можно публиковать (§2.3).
 */
export function sourcePolicyIssue(url: string): string | null {
  const host = sourceHost(url);
  if (!host) return null;

  const banned = BANNED_HOSTS.find(
    (item) => host.includes(item.match) || `${host}/`.includes(item.match),
  );
  if (!banned) return null;

  return `${banned.label} нельзя публиковать как источник (§2.3) — используйте площадку для поиска, а в источник добавьте официальную ссылку`;
}
