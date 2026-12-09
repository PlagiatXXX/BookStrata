import { createContext } from "react";

/**
 * Книга, которая только что «приземлилась» после drag-and-drop.
 * landingKey растёт с каждым броском — по нему dust-элементы
 * перемонтируются и анимация стартует заново.
 */
export interface LandedBook {
  bookId: string;
  landingKey: number;
}

/**
 * null вне редактора тир-листов (публичный просмотр) —
 * там анимация приземления не нужна.
 */
export const LandedBookContext = createContext<LandedBook | null>(null);
