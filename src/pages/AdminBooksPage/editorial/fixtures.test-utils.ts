import type { EditorialDraft } from "@/lib/adminBooksApi";

export function draftFixture(version: EditorialDraft["version"] = 2): EditorialDraft {
  return {
    bookId: 10, source: "draft", version, basePublicationVersion: null,
    updatedById: 1, updatedAt: "2026-12-26T11:32:00.000Z",
    payload: {
      schemaVersion: 1, book: { title: "Каштанка", authors: ["А. П. Чехов"] }, cover: {},
      locks: ["book.edition.isbn"], characters: [{ key: "dog", name: "Каштанка", privateAliases: ["Тётка"] }],
      progress: { passport: "pending", guide: "pending", dna: "pending", chain: "pending",
        insights: "pending", characters: "pending", review: "pending" },
    },
  };
}
