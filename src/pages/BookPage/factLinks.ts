// src/pages/BookPage/factLinks.ts
// Прямые ссылки на факты (§9.2–9.3): якорь факта и абсолютный адрес для
// «Поделиться». Номер факта — порядковый на странице, начиная с 1.

/** Якорь факта по его номеру: 1 → fact-1 */
export function factAnchor(factNumber: number): string {
  return `fact-${factNumber}`;
}

/** Абсолютная ссылка на факт: origin + путь страницы + якорь */
export function buildFactUrl(anchorId: string): string {
  if (typeof window === "undefined") return `#${anchorId}`;
  return `${window.location.origin}${window.location.pathname}#${anchorId}`;
}
