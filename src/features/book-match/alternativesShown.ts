// src/features/book-match/alternativesShown.ts
// Какие альтернативы BookMatch уже показаны на странице (§8).
// «Похожие книги» убирают из своей подборки только фактически показанные
// альтернативы, а не весь пул: иначе подборка сжимается без причины.
// Обычный модульный стор: подписка через useSyncExternalStore, без провайдера.
const EMPTY: ReadonlySet<string> = new Set();

let shown: ReadonlySet<string> = EMPTY;
const listeners = new Set<() => void>();

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) {
    if (!b.has(value)) return false;
  }
  return true;
}

/** Заменяет список показанных альтернатив; повторный тот же список — без рендера. */
export function setShownAlternatives(slugs: string[]): void {
  const next: ReadonlySet<string> = slugs.length > 0 ? new Set(slugs) : EMPTY;
  if (sameSet(next, shown)) return;
  shown = next;
  for (const listener of listeners) listener();
}

export function getShownAlternatives(): ReadonlySet<string> {
  return shown;
}

export function subscribeShownAlternatives(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
