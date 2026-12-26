import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import { axisKeys, sections } from "./progress.js";
import { currentOmission } from "./omissions.js";

type Step = 1 | 2 | 3 | 4 | 5 | 6;

function strings(values?: string[]) {
  return values?.map(value => value.trim()).filter(Boolean) ?? [];
}

function nameNotes({ dictionary = [], characters = [] }: EditorialPayload) {
  const normalize = (name: string) => name.trim().toLowerCase();
  const hidden = new Set(characters.flatMap(item => item.privateAliases ?? []).map(normalize));
  const safe = (name: string) => !hidden.has(normalize(name));
  const names = new Set<string>();
  for (const item of [...dictionary, ...characters]) {
    const name = item.name?.trim();
    if (!name || !safe(name)) continue;
    const original = item.originalName?.trim();
    const aliases = strings(item.aliases).filter(safe);
    const pair = original && safe(original) ? `${name} — ${original}` : name;
    names.add(aliases.length ? `${pair} (${aliases.join(", ")})` : pair);
  }
  return [...names];
}

function buildNotes(step: Step, data: EditorialPayload) {
  const { book, omissions = [] } = data;
  const notes = [...strings(data.notes), ...nameNotes(data)];
  if (book.unofficialTitle) notes.push("Русское название неофициальное. Официальное издание на русском языке не подтверждено.");
  if (step === 1) {
    if (book.originalTitle?.trim()) notes.push(`Оригинальное название: ${book.originalTitle.trim()}`);
    book.authors?.forEach((author, i) => {
      if (author.trim() && (book.authorIds?.[i] || (i === 0 && book.authorId))) {
        notes.push(`Автор в каталоге: ${author.trim()}`);
      }
    });
    const series = book.series;
    if (series?.name?.trim()) {
      const original = series.originalName?.trim();
      notes.push(`${series.id ? "Цикл в каталоге" : "Цикл"}: ${series.name.trim()}${original ? ` — ${original}` : ""}`);
    }
  }
  if (step === 3) {
    for (const { title, year } of book.contents ?? []) {
      if (title?.trim()) notes.push(`В составе сборника: ${title.trim()}${year == null ? "" : ` (${year})`}`);
    }
  }
  for (const { path, reason, comment } of omissions) {
    if (currentOmission(data, path)) notes.push(`${path}: ${reason}${comment?.trim() ? ` — ${comment.trim()}` : ""}`);
  }
  for (const key of axisKeys) {
    const axis = data.dna?.[key];
    if (axis?.value == null && axis?.reason?.trim()) notes.push(`dna.${key}.value: ${axis.reason.trim()}`);
  }
  return notes;
}

function materialsFor(step: Step, { book, sources = [] }: EditorialPayload) {
  const serviceRefs = new Set(Object.values(book.service ?? {}).flatMap(check => check?.refs ?? []));
  const materials = sources.filter(source => {
    if (source.id && serviceRefs.has(source.id)) return false;
    if (source.fields?.some(field => /^(book\.)?service(\.|$)/.test(field))) return false;
    return !source.step || source.step === "passport" || source.step === sections[step - 1]
      || (step > 1 && source.step === "guide");
  });
  if (step === 1) return [...new Set(materials.flatMap(({ url }) => url?.trim() ? [url.trim()] : []))];
  return materials.flatMap(({ title, url, scope, status }) => {
    if (status === "found" || !title?.trim() || !url?.trim() || !scope?.trim()) return [];
    return [{ title: title.trim(), url: url.trim(), scope: scope.trim() }];
  });
}

export function buildInput(step: Step, bookId: number, data: EditorialPayload): Record<string, unknown> {
  const { book, guide = {}, contextChain = [] } = data;
  const { edition = {}, series } = book;
  const title = book.title?.trim();
  const authors = strings(book.authors);
  const genre = book.genre?.trim() || null;
  const isbn = edition.isbn?.trim() || null;
  const common = { id: String(bookId), materials: materialsFor(step, data), notes: buildNotes(step, data) };
  if (step === 1) {
    return { ...common, title, authors, coverPage: data.cover.coverPage?.trim(), isbn, genres: genre ? [genre] : [] };
  }

  const input: Record<string, unknown> = {
    ...common,
    work: {
      title, authors, originalTitle: book.originalTitle?.trim() || null,
      series: series ? { name: series.name?.trim(), type: series.type?.trim() || null, number: series.number ?? null } : null,
      genre, tags: strings(book.tags), description: book.description?.trim() || null,
    },
    edition: {
      format: edition.format ?? null, publisher: edition.publisher?.trim() || null, year: edition.year ?? null,
      isbn, pages: edition.pages ?? null, age: edition.age?.trim() || null,
      translators: strings(edition.translators), illustrators: strings(edition.illustrators), compilers: strings(edition.compilers),
    },
  };
  if (step >= 3) {
    input.guide = {
      short_hook: guide.short_hook?.trim() || null, howToRead: guide.howToRead?.trim() || null,
      likes: guide.likes ?? [], friction: guide.friction ?? [], before: strings(guide.before),
    };
  }
  if (step >= 4) {
    input.usedFacts = contextChain.map(({ icon, title, text, quoteKind, sources }) => ({
      icon, title, text, ...(quoteKind && { quoteKind }),
      sources: (sources ?? []).map(({ title, url, place }) => ({ title, url, ...(place && { place }) })),
    }));
  }
  return input;
}
