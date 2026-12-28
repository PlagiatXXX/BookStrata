import type { EditorialPayload } from "@/lib/adminBooksApi";
import { passportServiceFields, type Comparison } from "../editorial/compare";
import { brief, decision } from "../editorial/notes";

type Book = EditorialPayload["book"];

function highlights(result: Comparison) {
  const proposed = (path: string) => result.rows.find(row => row.path === path && row.kind !== "same" && row.kind !== "invalid")?.value;
  const ratings = proposed("book.ratings") as Book["ratings"];
  const service = proposed("book.service") as Book["service"];
  const lines = new Set(result.incomingAlerts?.map(decision).filter(Boolean));
  for (const rating of ratings ?? []) {
    if (rating.count != null && rating.score != null && rating.scale != null) continue;
    const score = rating.score != null && rating.scale != null ? `${rating.score.toLocaleString("ru-RU")}/${rating.scale} — ` : "";
    const reason = rating.count == null ? "нет точного числа оценок" : "неизвестен балл или шкала";
    lines.add(`${rating.site}: ${score}${reason}. Не учитывается в общем рейтинге.`);
  }
  const representation = service?.representation;
  if (representation?.status === "confirmed") {
    lines.add(`ЛГБТ-персонажи или отношения: ${brief(representation.note ?? "Сверьте с выбранным изданием.")}`);
  }
  const restrictions = service?.restrictionsRU;
  if (restrictions?.status === "unverified") lines.add("Ограничения в РФ не проверены.");
  if (restrictions?.status === "possible" || restrictions?.status === "confirmed") {
    lines.add(`Ограничения в РФ: ${brief(restrictions.note ?? "Сверьте с официальными источниками.")}`);
  }
  return [...lines];
}

export function PassportSummary({ book, result }: { book: Book; result: Comparison }) {
  const fresh = result.rows.filter(row => row.kind === "new" && !passportServiceFields.has(row.path)).length;
  const conflicts = result.rows.filter(row => row.kind === "conflict").length;
  const locked = result.rows.filter(row => row.kind === "locked").length;
  const issues = highlights(result);
  return <section aria-label="Сводка паспорта" className="space-y-2 [overflow-wrap:anywhere]">
    <div>
      <h3 className="font-semibold">{[book.title, book.authors?.join(", ")].filter(Boolean).join(" · ")}</h3>
      <p className="text-sm text-[var(--ink-1)]">Новых полей: {fresh} · {conflicts ? `Расхождений: ${conflicts}` : "Расхождений нет"}
        {locked > 0 && ` · Защищено: ${locked}`}</p>
    </div>
    {(conflicts > 0 || locked > 0) && <p className="text-sm">Замены ниже нужно выбрать вручную.</p>}
    {!!issues.length && <div className="space-y-1 border-l-2 border-[var(--collection-primary)] pl-3">
      <p className="font-medium">Требует внимания</p>
      <ul className="list-disc space-y-1 pl-4 text-sm leading-relaxed">{issues.map(line => <li key={line}>{line}</li>)}</ul>
    </div>}
  </section>;
}
