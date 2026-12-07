import { describe, it, expect } from "vitest";
import { buildSeriesDescriptionPrompt } from "./SeriesDescriptionPrompt";

describe("buildSeriesDescriptionPrompt", () => {
  it("подставляет название цикла, автора, список книг и образец DIMILY", () => {
    const prompt = buildSeriesDescriptionPrompt({
      name: "Ведьмак",
      authorName: "Анджей Сапковский",
      books: [
        {
          title: "Последнее желание",
          seriesOrder: 1,
          seriesRole: "main",
          publishedYear: 1993,
          genre: "Фэнтези",
        },
        {
          title: "Сезон гроз",
          seriesOrder: 0.5,
          seriesRole: "prequel",
          publishedYear: 2013,
          genre: "Фэнтези",
        },
      ],
    });

    expect(prompt).toContain("«Ведьмак»");
    expect(prompt).toContain("Анджей Сапковский");
    expect(prompt).toContain("№1 «Последнее желание»");
    expect(prompt).toContain("№0,5 «Сезон гроз» (приквел)");
    expect(prompt).toContain("Эстель Маскейм (Did I Mention I Love You?)");
    expect(prompt).toContain("ОБРАЗЕЦ ИДЕАЛА");
  });

  it("корректно работает без автора и без привязанных книг", () => {
    const prompt = buildSeriesDescriptionPrompt({
      name: "Новый цикл",
      authorName: null,
      books: [],
    });

    expect(prompt).toContain("«Новый цикл»");
    expect(prompt).toContain("Автор: не указан");
    expect(prompt).toContain("пока не привязаны");
  });

  it("содержит строгие ограничения против выдумывания и галлюцинаций", () => {
    const prompt = buildSeriesDescriptionPrompt({
      name: "Малоизвестный цикл",
      authorName: "Иван Иванов",
      books: [],
    });

    expect(prompt).toContain("НЕ выдумывай");
    expect(prompt).toContain("ПРАВИЛА ДОСТОВЕРНОСТИ");
    expect(prompt).toContain("факт");
  });

  it("запрещает оговорки о неуверенности и не требует характеризовать устройство цикла вслепую", () => {
    const prompt = buildSeriesDescriptionPrompt({
      name: "Малоизвестный цикл",
      authorName: "Иван Иванов",
      books: [
        {
          title: "Первая книга",
          seriesOrder: 1,
          seriesRole: "main",
          publishedYear: 2023,
          genre: "Тёмная романтика",
        },
      ],
    });

    expect(prompt).toContain("ЗАПРЕТ НА НЕУВЕРЕННОСТЬ");
    expect(prompt).toContain("просто опусти");
    expect(prompt).toContain("не сообщай читателю о своём незнании");
    expect(prompt).toContain("по имеющимся данным");
    expect(prompt).toContain("нельзя достоверно определить");
    expect(prompt).toContain("только если точно известно");
    expect(prompt).not.toContain("пиши сдержанно и честно");
    expect(prompt).not.toContain(
      "как устроен цикл (единый сквозной сюжет или отдельные истории) и практическая рекомендация",
    );
  });
});
