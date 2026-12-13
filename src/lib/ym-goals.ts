/** Строковые идентификаторы условий action для reachGoal.
 * Счётчик берётся из VITE_YM_COUNTER_ID (см. getYmCounterId).
 * Числовые ID целей нужны только для Management/Reporting API.
 */

export const YM_GOALS = {
  /** Создание тир-листа (action) */
  TIERLIST_CREATE: "tierlist_create",

  /** Вход (action) */
  LOGIN: "login",

  /** Регистрация (action) */
  REGISTER: "register",

  /** Лайк (action) */
  LIKE: "like",

  /** Поиск книги (action) */
  BOOK_SEARCH: "book_search",

  /** Экспорт PNG (action) */
  EXPORT_PNG: "export_png",

  /** Обращение к ИИ-библиотекарю (action) */
  AI_LIBRARIAN: "ai_librarian",

  /** Генерация аватара (action) */
  AI_AVATAR: "ai_avatar",

  /** Копирование карты доната (action) */
  DONATE_COPY: "donate_copy",

  /** Завершение теста «Книжный ДНК» (action, идентификатор dna_complete) */
  DNA_COMPLETE: "dna_complete",

  /** Добавление книги на полку (action, идентификатор shelf_add) */
  SHELF_ADD: "shelf_add",
} as const;

export type YmGoalId = (typeof YM_GOALS)[keyof typeof YM_GOALS];
