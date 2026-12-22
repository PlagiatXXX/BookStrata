// bookText.ts — общие текстовые помощники страницы коллекции
// (обрезка аннотации и формат рейтинга) для гида и разворота-инспектора.

/** Лимит аннотации в карточках: дальше — страница книги, не дамп издательского текста */
const ANNOTATION_MAX_LENGTH = 280;
const ANNOTATION_MAX_SENTENCES = 2;

/**
 * Обрезает аннотацию книги до первых двух предложений (в пределах ~280
 * символов, по границе слова, если предложения длиннее), с многоточием.
 * Короткие аннотации возвращаются как есть.
 */
export function truncateBookAnnotation(description: string): string {
  const text = description.replace(/\s+/g, " ").trim();

  // Ищем границы предложений (запасное третье — чтобы знать, что текст длиннее двух)
  const sentenceEnds: number[] = [];
  for (
    let i = 0;
    i < text.length && sentenceEnds.length < ANNOTATION_MAX_SENTENCES + 1;
    i++
  ) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    const after = text[i + 1];
    if (after !== undefined && after !== " ") continue;
    let j = i + 1;
    while (text[j] === " ") j++;
    if (j >= text.length || /[A-ZА-ЯЁ0-9«"“]/.test(text[j])) {
      sentenceEnds.push(i + 1);
    }
  }

  const hasMoreThanMaxSentences = sentenceEnds.length > ANNOTATION_MAX_SENTENCES;
  if (!hasMoreThanMaxSentences && text.length <= ANNOTATION_MAX_LENGTH) return text;

  const firstSentences =
    sentenceEnds.length >= ANNOTATION_MAX_SENTENCES
      ? text.slice(0, sentenceEnds[ANNOTATION_MAX_SENTENCES - 1]).trim()
      : "";
  if (firstSentences && firstSentences.length <= ANNOTATION_MAX_LENGTH) {
    return `${firstSentences}…`;
  }
  return `${text.slice(0, ANNOTATION_MAX_LENGTH).replace(/\s+\S*$/, "")}…`;
}

/** Оценка редакции 0–10: целое — как есть, дробное — с запятой («7,1») */
export function formatGuideRating(rating: number): string {
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1).replace(".", ",");
}
