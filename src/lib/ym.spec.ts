import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { initYandexMetrika, getYmCounterId, reachYmGoal, DEFAULT_YM_COUNTER_ID } from "./ym";
import { YM_GOALS } from "./ym-goals";

/**
 * Счётчик Метрики должен инициализироваться ТОЛЬКО на продовых хостах.
 * Локальные превью (localhost, 127.0.0.1, vite preview) стреляли в продовый
 * счётчик и портили статистику (491 фейковая сессия за лето 2026).
 */

const COUNTER_ID_ENV = import.meta.env;

function setHostname(host: string) {
  window.location.assign(`https://${host}/`);
}

function injectedScripts(): number {
  return document.querySelectorAll('script[src*="mc.yandex.ru"]').length;
}

describe("initYandexMetrika", () => {
  beforeEach(() => {
    // лоадер вставляет свой тег перед первым <script> — нужен якорь
    document.head.innerHTML = "<script></script>";
    // счётчик задан как в продовой сборке
    (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID = "109755750";
    delete window.__PRERENDER__;
    delete window.ym;
    delete window._ymLoaded;
  });

  afterEach(() => {
    delete (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID;
  });

  it("не инициализирует счётчик без VITE_YM_COUNTER_ID", () => {
    delete (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID;
    setHostname("bookstrata.ru");

    initYandexMetrika();

    expect(injectedScripts()).toBe(0);
  });

  it("не инициализирует счётчик в режиме prerender", () => {
    window.__PRERENDER__ = true;
    setHostname("bookstrata.ru");

    initYandexMetrika();

    expect(injectedScripts()).toBe(0);
  });

  it("НЕ инициализирует счётчик на localhost", () => {
    setHostname("localhost");

    initYandexMetrika();

    expect(injectedScripts()).toBe(0);
  });

  it("НЕ инициализирует счётчик на 127.0.0.1 даже при взаимодействии", () => {
    setHostname("127.0.0.1");

    initYandexMetrika();
    window.dispatchEvent(new Event("scroll"));

    expect(injectedScripts()).toBe(0);
  });

  it("на bookstrata.ru создаёт очередь window.ym сразу, а скрипт откладывает до взаимодействия", () => {
    setHostname("bookstrata.ru");

    initYandexMetrika();

    expect(typeof window.ym).toBe("function");
    expect(injectedScripts()).toBe(0);

    window.dispatchEvent(new Event("scroll"));

    expect(injectedScripts()).toBe(1);

    // Повторное событие не дублирует скрипт
    window.dispatchEvent(new Event("click"));
    expect(injectedScripts()).toBe(1);
  });

  it("при флаге immediate: true внедряет скрипт сразу", () => {
    setHostname("bookstrata.ru");

    initYandexMetrika({ immediate: true });

    expect(injectedScripts()).toBe(1);
  });

  it("на www.bookstrata.ru загружает скрипт по событию взаимодействия", () => {
    setHostname("www.bookstrata.ru");

    initYandexMetrika();
    window.dispatchEvent(new Event("keydown"));

    expect(injectedScripts()).toBe(1);
  });
});

describe("getYmCounterId & reachYmGoal", () => {
  afterEach(() => {
    delete (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID;
    delete window.ym;
  });

  it("возвращает VITE_YM_COUNTER_ID если задан", () => {
    (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID = "99988877";
    expect(getYmCounterId()).toBe(99988877);
  });

  it("возвращает DEFAULT_YM_COUNTER_ID если VITE_YM_COUNTER_ID не задан", () => {
    delete (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID;
    expect(getYmCounterId()).toBe(DEFAULT_YM_COUNTER_ID);
  });

  it("вызывает window.ym с правильным counterId и goalId", () => {
    const ymSpy = vi.fn();
    window.ym = ymSpy;
    (COUNTER_ID_ENV as Record<string, unknown>).VITE_YM_COUNTER_ID = "55544433";

    reachYmGoal(YM_GOALS.REGISTER);

    expect(ymSpy).toHaveBeenCalledWith(55544433, "reachGoal", "register");
  });

  it("не бросает ошибку если window.ym не определен", () => {
    delete window.ym;
    expect(() => reachYmGoal(YM_GOALS.REGISTER)).not.toThrow();
  });
});

describe("YM_GOALS (цели счётчика 109755750)", () => {
  it("передаёт ключи action, а не ID из Management API", () => {
    expect(YM_GOALS).toEqual({
      GUEST_EDITOR: 'guest_editor_open', GUEST_SEARCH: 'guest_search', GUEST_EMPTY: 'guest_search_empty',
      GUEST_FIRST_BOOK: 'guest_first_book', GUEST_FIVE_BOOKS: 'guest_five_books',
      GUEST_SAVE: 'guest_save_attempt', GUEST_SHARE: 'guest_share_attempt', GUEST_EXPAND: 'guest_search_expand',
      GUEST_REGISTER: 'guest_register', GUEST_SAVED: 'guest_saved', GUEST_REGISTERED_SAVED: 'guest_registered_saved',
      TIERLIST_CREATE: "tierlist_create", LOGIN: "login", REGISTER: "register",
      LIKE: "like", BOOK_SEARCH: "book_search", EXPORT_PNG: "export_png",
      AI_LIBRARIAN: "ai_librarian", AI_AVATAR: "ai_avatar", DONATE_COPY: "donate_copy",
      DNA_COMPLETE: "dna_complete", SHELF_ADD: "shelf_add",
    });
  });
});
