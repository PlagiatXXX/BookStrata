// backend/src/lib/sourcePolicy.ts
// Политика источников (§2.3): Wikipedia, Goodreads, LiveLib, ЛитРес, Яндекс
// Книги, MyBook и магазины допустимы для исследования, но публиковать ссылки
// на них нельзя; пиратские библиотеки исключены полностью. Список совпадает
// с клиентским (src/lib/sourcePolicy.ts), чтобы админка и API не расходились.

interface BannedHost {
  match: string;
  label: string;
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
  { match: "flibusta.", label: "пиратская библиотека" },
  { match: "libgen.", label: "пиратская библиотека" },
  { match: "royallib.", label: "пиратская библиотека" },
  { match: "litmir.", label: "пиратская библиотека" },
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

/** Площадку нельзя публиковать как источник — текст ошибки, иначе null */
export function sourcePolicyIssue(url: string): string | null {
  const host = sourceHost(url);
  if (!host) return null;

  const banned = BANNED_HOSTS.find((item) => host.includes(item.match));
  if (!banned) return null;

  return `${banned.label} нельзя публиковать как источник (§2.3) — используйте площадку для поиска, а в источник добавьте официальную ссылку`;
}
