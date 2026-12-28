import { describe, expect, it } from "vitest";
import { draftFixture } from "./fixtures.test-utils";
import { firstUnfinished, suggestedStatus, dnaCount, editSection } from "./progress";

describe("Прогресс редактора", () => {
  it("разрешает закончить №4 без фактов и цитаты, но не скрывает ошибки импорта", () => {
    const data = draftFixture().payload;
    expect(suggestedStatus(data, "chain")).toBe("processed");
    expect(suggestedStatus({ ...data, contextChain: [] }, "chain")).toBe("processed");
    expect(suggestedStatus({ ...data, contextChain: [], omissions: [{ path: "contextChain", reason: "insufficient_materials" }] }, "chain")).toBe("processed");
    expect(suggestedStatus({ ...data, contextChain: [], alerts: { chain: ["Ошибка ссылки"] } }, "chain")).toBe("attention");
    expect(suggestedStatus({ ...data, contextChain: [{ title: "Не дописан" }] }, "chain")).toBe("attention");
  });

  it("пропускает обработанные и неприменимые разделы и возвращает к замечаниям", () => {
    const { progress } = draftFixture().payload;
    expect(firstUnfinished({ ...progress, passport: "processed", guide: "not_applicable", dna: "attention" })).toBe("dna");
    expect(firstUnfinished({ ...progress, passport: "in_progress" })).toBe("passport");
  });

  it("не считает пустоту или неприменимость одного поля неприменимостью всего раздела", () => {
    const data = { ...draftFixture().payload, contextChain: [], characters: [] };
    expect(suggestedStatus(data, "characters")).toBe("attention");
    expect(suggestedStatus({ ...data, omissions: [{ path: "characters", reason: "not_applicable" }] }, "characters")).toBe("not_applicable");
    expect(suggestedStatus({ ...data, omissions: [{ path: "contextChain.quote", reason: "not_applicable" }] }, "chain")).toBe("attention");
    expect(suggestedStatus({ ...data, contextChain: [{ title: "Факт", text: "Текст" }],
      omissions: [{ path: "contextChain.quote", reason: "not_confirmed" }] }, "chain")).toBe("processed");
    expect(suggestedStatus({ ...data, insights: { terms: [], questions: [] } }, "insights")).toBe("attention");
  });

  it("учитывает ноль в ДНК, оставляет неполный раздел на рассмотрение и сохраняет причины", () => {
    const dna = { pace: { value: 0 }, storyFocus: { value: 70 }, emotionalWeight: { value: 20 },
      darkness: { value: 10 }, scope: { value: 80 }, complexity: { value: null, reason: "Нет текста" } };
    const data = editSection(draftFixture().payload, "dna", { dna });
    expect(dnaCount(data)).toBe(5);
    expect(data.progress.dna).toBe("in_progress");
    expect(suggestedStatus(data, "dna")).toBe("attention");
    expect(suggestedStatus({ ...data, dna: { ...dna, complexity: { value: 20 } } }, "dna")).toBe("processed");
    expect(data.dna?.complexity?.reason).toBe("Нет текста");
  });

  it("снимает готовность после правок и не подменяет отчёт ручной отметкой", () => {
    const data = draftFixture().payload;
    data.progress.review = "processed";
    data.progress.passport = "processed";
    const updated = editSection(data, "passport", { book: { title: "Другая книга" } });
    expect(updated.progress).toMatchObject({ passport: "attention", review: "attention" });
    expect(suggestedStatus(updated, "review")).toBe("attention");
    expect(suggestedStatus({ ...data, alerts: { passport: ["Противоречие"] } }, "passport")).toBe("attention");
  });
});
