/** Слова, которые не несут смысла в поисковом запросе. */
const STOP_WORDS = new Set([
  "и", "в", "во", "на", "с", "со", "из", "от", "до", "по", "за", "для",
  "о", "об", "про", "при", "к", "ко", "у", "не", "ни", "но", "а", "или",
  "что", "как", "это", "же", "ли", "бы",
  "the", "of", "a", "an", "and", "or", "in", "on", "for", "to", "with",
]);

/**
 * Разбивает поисковый запрос на значимые слова.
 * Нормализация: lowercase, ё→е, удаление стоп-слов, дублей и односимвольных токенов.
 */
export function tokenizeQuery(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/ё/g, "е")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  return Array.from(new Set(tokens));
}

/**
 * Текст запроса для внешних поисковиков (Google Books / OpenLibrary).
 * Поисковики сами токенизируют строку, поэтому отдаём значимые слова
 * через пробел — так «уоллес белая полоса» находится, а не превращается
 * в поиск точной фразы в названии.
 */
export function buildExternalSearchQuery(query: string): string {
  const tokens = tokenizeQuery(query);
  return tokens.length > 0 ? tokens.join(" ") : query.trim();
}
