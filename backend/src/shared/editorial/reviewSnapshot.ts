import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import { sections as reviewSections } from "./types.js";
import { axisKeys, sections } from "./progress.js";
import { buildInput } from "./buildInput.js";
import { currentOmission } from "./omissions.js";
import { fieldAt } from "./fields.js";

export type ReviewRecord = NonNullable<EditorialPayload["reviews"]>[number];
export type ReviewSnapshot = Extract<ReviewRecord["snapshot"], Record<string, unknown>> & { coverPage: string; notes: string[] };
type Source = NonNullable<EditorialPayload["sources"]>[number];

const material = ({ title, url, scope }: Source) => ({ title, url, scope });
const link = ({ title, url, place }: Source) => ({ title, url, ...(place && { place }) });

// Формат обмена не содержит привязок к записям каталога и старых полей публичной карточки.
export function buildReviewSnapshot(bookId: number, data: EditorialPayload, focus: string[] = [], revision = String(crypto.randomUUID())): ReviewSnapshot {
  const { book, dna, insights, sources = [] } = data;
  const { edition, guide, usedFacts, work, notes } = buildInput(6, bookId, data);
  const id = String(bookId);
  const passport = {
    ...work as object, edition, firstYear: book.firstYear ?? null, firstVolumeYear: book.firstVolumeYear ?? null,
    serialYears: book.serialYears || null, contents: book.contents?.map(({ title, year }) => ({ title, year: year ?? null })) ?? [],
    genreReason: book.genreReason || null,
    // Старые агрегаты без даты и первоисточника не являются новыми наблюдениями.
    ratings: book.ratings?.filter(r => r.ref || r.date || r.method)
      .map(({ site, score, scale, count, method, date, ref }) => ({ site, score, scale, count, method, date, ref })) ?? [],
    service: {
      representation: book.service?.representation ?? { status: "unknown", note: "Сведения не внесены", refs: [] },
      restrictionsRU: book.service?.restrictionsRU ?? { status: "unverified", note: "Проверка не внесена", refs: [] },
    },
  };
  const axes = Object.fromEntries(axisKeys.map(key => {
    const axis = dna?.[key];
    return [key, { value: axis?.value ?? null, level: axis?.level ?? "insufficient", reason: axis?.reason || "Оценка не обоснована",
      sources: axis?.sources?.map(({ type, title, url, date, scope }) => ({ type, title, url, date, scope })) ?? [] }];
  }));
  const evidence = insights?.evidence;
  const blocks = {
    terms: insights?.terms?.map(({ term, definition }) => ({ term, definition })) ?? [],
    frameworks: insights?.frameworks ?? [], practices: insights?.practices ?? [], questions: insights?.questions ?? [],
    evidence: evidence ? { summary: evidence.summary, checkedAt: evidence.checkedAt, claims: evidence.claims?.map(claim => ({
      ...claim, sources: claim.sources?.map(link),
    })) } : null,
  };
  const characters = data.characters?.map(hero => ({
    key: hero.key, name: hero.name, originalName: hero.originalName || null, aliases: hero.aliases ?? [], privateAliases: hero.privateAliases ?? [],
    role: hero.role, description: hero.description, traits: hero.traits ?? [], relations: hero.relations ?? [], sources: hero.sources?.map(material) ?? [],
    quote: hero.quote ? { ...hero.quote, translator: hero.quote.translator || null, source: hero.quote.source && link(hero.quote.source) } : null,
  })) ?? [];
  const values = [passport, guide, { analysis: dna?.analysis || null, ...axes }, usedFacts, blocks, characters];
  const context = [...notes as string[]];
  context.push(Object.values(edition as object).some(v => Array.isArray(v) ? v.length : v != null)
    ? "Сверить выбранное издание по реквизитам и обложке." : "Издание не определено.");
  if (!book.unofficialTitle) context.push("Проверь статус русского названия и наличие официального перевода.");
  if (book.alternateTitles?.length) context.push(`Варианты названия: ${book.alternateTitles.join(", ")}`);
  if (book.series?.originalName) context.push(`Оригинальное название цикла: ${book.series.originalName}`);
  if (book.anonymous) context.push("Произведение отмечено редактором как анонимное.");
  const card = reviewSections.map((root, i) => {
    const section = sections[i]!;
    const doc: Record<string, unknown> = { id, [root]: values[i], alerts: data.alerts?.[section] ?? [] };
    const refs = sources.filter(s => (s.step ?? "passport") === section);
    if (i === 0) {
      doc.sources = refs.filter(s => s.id).map(({ id, title, url, date, status, scope, fields, note }) =>
        ({ id, title, url, date, status, scope: scope ?? null, fields: fields ?? [], note }));
    } else if (i === 1 || i === 4) doc.sources = refs.map(material);
    for (const ref of refs) {
      if (i === 0 ? !ref.id : i !== 1 && i !== 4) context.push(`Дополнительный материал (${root}): ${JSON.stringify(material(ref))}`);
    }
    const omissions = data.omissions?.filter(o => {
      const value = fieldAt(doc, o.path);
      return currentOmission(data, o.path) && (value === null || (Array.isArray(value) && !value.length));
    }).map(({ path, reason, comment }) => ({ path, reason, comment: comment?.trim() || reason }));
    if (omissions?.length) doc.omissions = omissions;
    return doc;
  });
  // Отдельная копия в том же виде, который увидит модель и сохранит сервер.
  return JSON.parse(JSON.stringify({ id, revision, coverPage: data.cover.coverPage?.trim() ?? "", card,
    focus: [...new Set(focus.map(path => ['book.alternateTitles', 'book.unofficialTitle', 'book.anonymous', 'book.series.originalName'].includes(path) ? 'book' : path))], notes: context }));
}

