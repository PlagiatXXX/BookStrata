import { describe, expect, it } from "vitest";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { editorialPayloadSchema } from "../../../../backend/src/modules/admin-books/editorialDraft.schema";
import { fact, factReport, issue, reportFor, reviewForm } from "./review.test-utils";
import { buildReviewSnapshot } from "./reviewSnapshot";
import { importReview, reviewChanges, reviewOverview } from "./review";
import { applyCorrections, decide, excludeFact, undoCorrections } from "./reviewActions";

const one = "contextChain[0]", two = "contextChain[1]", three = "contextChain[2]";
const form = (): EditorialPayload => ({ ...reviewForm(), contextChain: [fact(1), fact(2), fact(3)] });
const overview = (data: EditorialPayload) => reviewOverview(data, 10);
const verified = (data: EditorialPayload) => overview(data).facts.filter(item => item.verified).map(item => item.path);

function check(data: EditorialPayload, checked: string[], issues: ReturnType<typeof issue>[] = [], focus: string[] = []) {
  const snapshot = buildReviewSnapshot(10, data, focus);
  return importReview({ ...data, reviews: [...data.reviews ?? [], { snapshot }] }, factReport(snapshot, checked, issues));
}

describe("Адресная проверка фактов №7", () => {
  it("исключает без причины, переносит привязки соседа и отменяет исключение вместе с ними", () => {
    const data = check(form(), [one, three], [issue(two, fact(2), null, "unconfirmed")]);
    data.locks = [`${three}.title`];
    data.omissions = [{ path: `${three}.text`, reason: "other", manual: true }];
    const removed = excludeFact(data, 10, overview(data).facts[1]);
    expect(removed.contextChain).toEqual([fact(1), fact(3)]);
    expect(removed.locks).toEqual([`${two}.title`]);
    expect(removed.omissions).toEqual([{ path: `${two}.text`, reason: "other", manual: true }]);
    expect(removed.progress.review).toBe("processed");
    expect(removed.reviews).toEqual(data.reviews);
    const undone = undoCorrections(data, removed, removed, 10);
    expect(undone.contextChain).toEqual(data.contextChain);
    expect(undone.locks).toEqual(data.locks);
    expect(undone.omissions).toEqual(data.omissions);
    expect(overview(undone).issues).toHaveLength(1);
  });

  it("защищает закреплённый пункт, не удаляет соседний из устаревшей карточки", () => {
    const data = check(form(), [one, three], [issue(two, fact(2), null, "unconfirmed")]);
    const entry = overview(data).facts[1];
    data.locks = [`${two}.title`];
    expect(() => excludeFact(data, 10, entry)).toThrow(/подтверд/i);
    const next = excludeFact(data, 10, entry, true);
    expect(next.locks).toEqual([]);
    expect(() => excludeFact(next, 10, entry, true)).toThrow(/изменил|устарел/i);
    expect(next.contextChain).toEqual([fact(1), fact(3)]);
  });

  it("читает старый отчёт, но отметка всего раздела или одного поля не подтверждает историю", () => {
    const data = form();
    const snapshot = buildReviewSnapshot(10, data);
    const old = editorialPayloadSchema.parse(importReview({ ...data, reviews: [{ snapshot }] }, reportFor(snapshot)));
    expect(old.progress.review).toBe("attention");
    expect(verified(old)).toEqual([]);
    expect(verified(check(form(), [one, `${two}.text`]))).toEqual([one]);
    expect(verified(check(form(), [one, two, three]))).toEqual([one, two, three]);
  });

  it("не считает спорный факт подтверждённым, даже если его включили в checked и оставили вручную", () => {
    const data = check(form(), [one, two, three], [issue(`${two}.text`, "Текст 2", null, "disputed")]);
    const next = decide(data, 10, overview(data).issues[0], "confirmed");
    expect(verified(next)).toEqual([one, three]);
    expect(next.progress.review).toBe("attention");
  });

  it("после удаления из середины сохраняет подтверждение, старый адрес решения и текущий адрес замечания", () => {
    const data = check(form(), [one], [issue(two, fact(2), null, "unchecked"), issue(three, fact(3), null, "unconfirmed")]);
    const next = decide(data, 10, overview(data).issues[1], "deferred");
    next.contextChain!.splice(1, 1);
    expect(reviewChanges(next.reviews![0].snapshot, buildReviewSnapshot(10, next)).paths).toEqual([]);
    expect(overview(next).issues).toMatchObject([{ path: two, decisionPath: three, live: fact(3), stale: false, decision: { action: "deferred" } }]);
    expect(verified(next)).toEqual([one]);
    const final = check(next, [two], [], [two]);
    expect(verified(final)).toEqual([one, two]);
    expect(overview(final).issues).toEqual([]);
    expect(final.progress.review).toBe("processed");
  });

  it("после удаления сохраняет проверку переехавшего факта и цитаты; изменение источника затрагивает только его факт", () => {
    const quote = { ...fact(4), icon: "format_quote", quoteKind: "work" };
    const data = check({ ...form(), contextChain: [fact(1), fact(2), fact(3), quote] }, [one, three, "contextChain[3]"], [issue(two, fact(2), null, "unconfirmed")]);
    data.contextChain!.splice(1, 1);
    expect(verified(data)).toEqual([one, two]);
    expect(overview(data).changes.paths).toEqual([]);
    data.contextChain![1].sources![0].url = "https://example.org/other";
    expect(verified(data)).toEqual([one]);
    expect(overview(data).changes.paths).toEqual([two]);
    expect(verified(check(data, [two], [], [two]))).toEqual([one, two]);
  });

  it("не переносит проверку на добавленный дубликат или новый текст по тому же индексу", () => {
    const data = check(form(), [one, two, three]);
    data.contextChain = [fact(3), fact(3), fact(4), fact(1)];
    expect(verified(data)).toEqual(["contextChain[3]"]);
    data.book.authors = ["Другой автор"];
    expect(verified(data)).toEqual([]);
  });

  it("после удаления дубля более поздняя неоднозначная проверка не возвращает прежнее подтверждение", () => {
    const data = check({ ...form(), contextChain: [fact(1), fact(3)] }, [one, two]);
    data.contextChain = [fact(1), fact(1), fact(3)];
    const disputed = check(data, [], [issue(one, fact(1), null, "unconfirmed"), issue(two, fact(1), null, "unconfirmed")], [one, two]);
    const removed = excludeFact(disputed, 10, overview(disputed).facts[1]);
    expect(verified(removed)).toEqual([two]);
    expect(overview(removed).changes.paths).toEqual([one]);
    expect(removed.progress.review).toBe("attention");
    const rechecked = check(removed, [one], [], [one]);
    expect(verified(rechecked)).toEqual([one, two]);
    expect(rechecked.progress.review).toBe("processed");
  });

  it("помнит удаление цитаты до сверки раздела, не отменяя проверку истории", () => {
    const quote = { ...fact(4), icon: "format_quote", quoteKind: "work" };
    const data = check({ ...form(), contextChain: [fact(1), quote] }, [one, two]);
    data.contextChain!.pop();
    expect(overview(data).changes.paths).toEqual(["contextChain"]);
    expect(verified(data)).toEqual([one]);
    const rechecked = check(data, [one], [], ["contextChain"]);
    expect(overview(rechecked).changes.paths).toEqual([]);
    expect(verified(rechecked)).toEqual([one]);
  });

  it("сверка только A при запросе всего раздела не снимает общее спорное замечание с Б", () => {
    const data = check({ ...form(), contextChain: [fact(1), fact(2)] }, [one, two], [
      issue("contextChain", [fact(1), fact(2)], null, "disputed"),
    ]);
    expect(verified(data)).toEqual([]);
    const partial = check(data, [one], [], ["contextChain"]);
    expect(verified(partial)).not.toContain(two);
    expect(overview(partial).facts[1].issues[0]?.problem).toBe("Сверить с оригиналом");
    expect(partial.progress.review).toBe("attention");
    const complete = check(partial, [one, two], [], ["contextChain"]);
    expect(verified(complete)).toEqual([one, two]);
    expect(complete.progress.review).toBe("processed");
  });

  it("не снимает проблему после выборочной проверки только заголовка, учитывает более позднюю проверку факта", () => {
    const first = check(form(), [one, two, three]);
    const dispute = check(first, [], [issue(two, fact(2), null, "unconfirmed")], [two]);
    const part = check(dispute, [`${two}.title`], [], [`${two}.title`]);
    expect(verified(part)).toEqual([one, three]);
    expect(verified(check(part, [two], [], [two]))).toEqual([one, two, three]);
  });

  it("точечный отчёт по новому тексту не подтверждает версию до правки и не обнуляет проверенных соседей", () => {
    const data = check(form(), [one, two, three]);
    data.contextChain![1] = fact(4);
    const rechecked = check(data, [two], [], [two]);
    expect(verified(rechecked)).toEqual([one, two, three]);
    rechecked.contextChain!.shift();
    expect(verified(rechecked)).toEqual([one, two]);
    expect(overview(rechecked).changes.paths).toEqual([]);
    rechecked.contextChain![0].text = "Теперь это другая история";
    expect(verified(rechecked)).toEqual([two]);
    expect(overview(rechecked).changes.paths).toEqual([one]);
  });

  it("не возвращает подтверждение при перепроверке одного из полей ранее спорного факта", () => {
    const data = check(form(), [one, two, three], [issue(`${two}.text`, "Текст 2", null, "disputed")]);
    const partial = check(data, [`${two}.text`], [], [`${two}.text`]);
    expect(verified(partial)).toEqual([one, three]);
    expect(verified(check(partial, [two], [], [two]))).toEqual([one, two, three]);
  });

  it("не показывает противоречивые итоги, когда проверенную ошибку заменили в выборочном отчёте", () => {
    const data = check(form(), [one, three], [issue(two, fact(2), null, "unchecked")]);
    const replacement = { ...fact(2), text: "Исправлено" };
    const next = check(data, [], [{ ...issue(two, fact(2), replacement), sources: replacement.sources }], [two]);
    const corrected = applyCorrections(next, 10, [{ row: overview(next).issues[0] }]);
    expect(verified(corrected)).toEqual([one, two, three]);
    expect(overview(corrected).issues).toEqual([]);
    expect(overview(corrected).changes.paths).toEqual([]);
    expect(corrected.progress.review).toBe("processed");
  });

  it("принимает вместе с источником точную проверенную замену после сдвига, но не последующие правки", () => {
    const replacement = { ...fact(3), text: "Вошёл в шорт-лист", sources: [{ title: "Список", url: "https://example.org/work" }] };
    const data = check(form(), [one, two], [issue(three, fact(3), replacement)]);
    data.contextChain!.shift();
    const next = applyCorrections(data, 10, [{ row: overview(data).issues[0] }]);
    expect(next.contextChain).toEqual([fact(2), replacement]);
    expect(next.reviews![0].decisions).toEqual([{ path: three, action: "accepted" }]);
    expect(verified(editorialPayloadSchema.parse(next))).toEqual([one, two]);
    expect(next.progress.review).toBe("processed");
    next.contextChain![1].text = "Получил премию";
    expect(verified(next)).toEqual([one]);
  });

  it("не разрешает публикацию правки без подтверждающей ссылки или с другим нерешённым замечанием", () => {
    const replacement = { ...fact(2), text: "Новая версия" };
    const edit = issue(two, fact(2), replacement);
    for (const problems of [[{ ...edit, sources: [] }], [edit], [{ ...edit, sources: replacement.sources }, issue(`${two}.text`, "Текст 2", null, "unconfirmed")]]) {
      const data = check(form(), [one, three], problems);
      data.reviews![0].decisions = [{ path: two, action: "accepted" }];
      data.contextChain![1] = replacement;
      expect(verified(data)).toEqual([one, three]);
    }
  });
});
