// src/utils/searchHistory.spec.ts
import { beforeEach, describe, expect, it } from "vitest";
import {
  MAX_SEARCH_HISTORY,
  SEARCH_HISTORY_KEY,
  addSearchHistory,
  clearSearchHistory,
  readSearchHistory,
  removeSearchHistory,
} from "./searchHistory";

describe("searchHistory", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("добавляет запрос в начало и обрезает пробелы", () => {
    expect(addSearchHistory("  Дюна  ")).toEqual(["Дюна"]);
  });

  it("не сохраняет запросы короче 2 символов и пустые", () => {
    expect(addSearchHistory(" ")).toEqual([]);
    expect(addSearchHistory("Д")).toEqual([]);
    expect(readSearchHistory()).toEqual([]);
  });

  it("дедуплицирует без учёта регистра, поднимая запрос наверх", () => {
    addSearchHistory("Дюна");
    addSearchHistory("Гарри Поттер");
    expect(addSearchHistory("дюна")).toEqual(["дюна", "Гарри Поттер"]);
  });

  it(`хранит не больше ${MAX_SEARCH_HISTORY} последних запросов`, () => {
    ["Дюна", "Гарри Поттер", "Пелевин", "Толкин", "Азимов"].forEach(
      (query) => addSearchHistory(query),
    );
    expect(readSearchHistory()).toEqual([
      "Азимов",
      "Толкин",
      "Пелевин",
      "Гарри Поттер",
    ]);
  });

  it("удаляет запрос без учёта регистра", () => {
    addSearchHistory("Дюна");
    addSearchHistory("Пелевин");
    expect(removeSearchHistory("дюна")).toEqual(["Пелевин"]);
    expect(readSearchHistory()).toEqual(["Пелевин"]);
  });

  it("очищает историю", () => {
    addSearchHistory("Дюна");
    clearSearchHistory();
    expect(readSearchHistory()).toEqual([]);
  });

  it("игнорирует битый JSON и нестроковые элементы", () => {
    localStorage.setItem(SEARCH_HISTORY_KEY, "{not-json");
    expect(readSearchHistory()).toEqual([]);

    localStorage.setItem(
      SEARCH_HISTORY_KEY,
      JSON.stringify(["Дюна", 42, null, "  ", "Пелевин"]),
    );
    expect(readSearchHistory()).toEqual(["Дюна", "Пелевин"]);
  });
});
