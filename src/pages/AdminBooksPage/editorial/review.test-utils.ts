import type { EditorialPayload } from "@/lib/adminBooksApi";
import { draftFixture } from "./fixtures.test-utils";

export function reviewForm(): EditorialPayload {
  return {
    ...draftFixture().payload,
    cover: { coverPage: "https://example.org/cover", coverImageUrl: "/uploads/cover.jpg" },
    book: { title: "Рассказ", authors: ["Автор"], authorId: 19, firstYear: 1910, description: "Описание", tags: ["лес"],
      edition: { format: "print", translators: ["Иванов"], pages: 123 }, series: { id: 12, name: "Цикл", number: 1 } },
    sources: [{ step: "passport", id: "s1", title: "Издатель", url: "https://example.org/work", date: "2026-12-01",
      status: "read", scope: "Аннотация", fields: ["description"], note: "Сверено" }],
    characters: [], guide: { short_hook: "Вопрос", before: ["Совет"], howToRead: "Вслух" },
    notes: ["Проверить перевод"], dictionary: [{ name: "Иван", originalName: "John", characterId: 21 }],
    omissions: [{ path: "book.edition.isbn", reason: "not_confirmed", comment: "Отсутствует на сайте" },
      { path: "book.firstYear", reason: "other", comment: "Устарело" }],
  };
}

export function issue(path: string, current: unknown, proposed: unknown, status = "error") {
  return { path, current, proposed, status, problem: "Сверить с оригиналом", sources: [{ title: "Текст", url: "https://example.org/work" }] };
}

export function fact(n: number) {
  return { icon: "history_edu", title: `История ${n}`, text: `Текст ${n}`,
    sources: [{ title: `Архив ${n}`, url: `https://example.org/source/${n}` }] };
}

export function factReport(snapshot: { id: string; revision: string; focus: string[] }, checked: string[], issues: ReturnType<typeof issue>[] = []) {
  const report = JSON.parse(reportFor(snapshot, issues));
  report.review.find((entry: { section: string }) => entry.section === "contextChain").checked = checked;
  return JSON.stringify(report);
}

export function reportFor(snapshot: {id: string; revision: string; focus: string[]}, issues: ReturnType<typeof issue>[] = []) {
  const review = ["book", "guide", "dna", "contextChain", "insights", "characters"].flatMap(section => {
    const belongs = (path: string) => path.split(/[.[]/)[0] === section;
    const checked = snapshot.focus.length ? snapshot.focus.filter(belongs) : [section];
    const rows = issues.filter(item => belongs(item.path));
    return checked.length ? [{ section, status: rows[0]?.status ?? "verified", checked, issues: rows }] : [];
  });
  return JSON.stringify({ id: snapshot.id, revision: snapshot.revision, review, alerts: ["Обновился счётчик: 555"] });
}
