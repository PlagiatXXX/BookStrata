// Общая «живая» поверхность карточек хаба жанра на тёмном фоне страницы:
// полупрозрачный градиент с акцентом жанра + читаемая рамка.
// brutal-card (var(--bg-1)) на тёмной теме почти прозрачен — карточки
// «растворяются» в фоне, поэтому для хаба задаём поверхность инлайн-стилем.
import type { CSSProperties } from "react";

export const TOPIC_CARD_STYLE: CSSProperties = {
  background:
    "linear-gradient(160deg, color-mix(in srgb, var(--accent-main) 14%, rgba(255,255,255,0.05)), rgba(255,255,255,0.03) 55%, rgba(0,0,0,0.20))",
  borderColor: "rgba(255,255,255,0.14)",
};
