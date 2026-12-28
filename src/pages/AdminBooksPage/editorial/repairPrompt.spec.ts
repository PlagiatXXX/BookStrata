import { describe, expect, it } from "vitest";
import { repairPrompt, changeAnswer, responseProblem } from "./repairPrompt";

const raw = '{"id":"10","guide":{"before":["1","2","3","4"],"likes":[{"reason":""}]}}';
const errors = [{ path: "guide.before", message: "must NOT have more than 3 items" },
  { path: "guide.likes[0].reason", message: "must match pattern" }];

describe("Исправление ответа", () => {
  it("перечисляет все ошибки и значения; исходное задание и весь объект нужны только для нового диалога", () => {
    const same = repairPrompt("Задание №2", raw, errors, false);
    expect(same).toContain('guide.before');
    expect(same).toContain('["1","2","3","4"]');
    expect(same).toContain('не более 3');
    expect(same).toContain('guide.likes[0].reason');
    expect(same).toContain('без Markdown');
    expect(same).not.toContain(raw);
    expect(same).not.toContain("Задание №2");
    const other = repairPrompt("Задание №2", raw, errors, true);
    expect(other).toContain(raw);
    expect(other).toContain("Задание №2");
  });

  it("для чужой книги, шага и сообщения без доступа возвращает исходный запрос", () => {
    for (const error of [{ path: "id", message: "Ответ относится к другой книге" }, { path: "guide", message: "Ответ не соответствует шагу" }]) {
      expect(repairPrompt("Задание", raw, [error], true)).toBe("Задание");
    }
    expect(responseProblem("Нет доступа к источникам", [])).toBe("unavailable");
    expect(responseProblem("Всё готово, вот результат:", [])).toBe("invalid");
    expect(responseProblem("{\"id\":\"10\"", [])).toBe("incomplete");
    expect(responseProblem('```json\n{"a":"}{"}\n```', [])).toBeUndefined();
    expect(responseProblem('{}\n{}', [])).toBe("multiple");
    expect(repairPrompt("Задание", "Не удалось открыть материалы", [], true)).toBe("Задание");
  });

  it("не путает пояснения с обрывом и позволяет исправить поле в скопированном ответе", () => {
    const text = `Готово:\n${raw.replace('{', '{\\\n&#x20;')}\nКонец.`;
    expect(responseProblem(text, errors)).toBeUndefined();
    expect(repairPrompt("Задание", text, errors, false)).toContain('["1","2","3","4"]');
    expect(JSON.parse(changeAnswer(text, "guide.before", '["Новый"]')).guide.before).toEqual(["Новый"]);
    expect(responseProblem(`${raw}\nВторой вариант:\n${raw}`, [])).toBe("multiple");
    expect(responseProblem('{"id": }', [])).toBe("invalid");
  });

  it("меняет только указанный фрагмент, не разрешает менять id или создавать посторонние ключи", () => {
    const fixed = changeAnswer(raw, "guide.likes[0].reason", '"Польза"');
    expect(JSON.parse(fixed).guide).toEqual({ before: ["1", "2", "3", "4"], likes: [{ reason: "Польза" }] });
    expect(JSON.parse(changeAnswer(raw, "guide.before", '["Совет"]')).guide.before).toEqual(["Совет"]);
    expect(() => changeAnswer(raw, "id", '"11"')).toThrow();
    expect(() => changeAnswer(raw, "guide.unknown", "true")).toThrow();
  });
});
