import { z } from "zod";
import { steps, type Snapshot } from "../../shared/editorial/types.js";
import { validateInput, validateResponse } from "../../shared/editorial/validate.js";

export const draftSchemaVersion = 1;
export const editorialTextLimit = 32_768;
const text = z.string().max(editorialTextLimit);
const strings = z.array(text);
const id = z.int().positive();
const url = z.url({ protocol: /^https?$/ }).max(4096).refine(value => {
  if (!URL.canParse(value)) return false;
  const parsed = new URL(value);
  return !parsed.username && !parsed.password;
}, "Нужен адрес HTTP(S) без учётных данных");
const file = z.union([url, z.string().max(4096).regex(/^\/(?!\/)[^\\\s]*$/), z.literal("")]).nullable();
const path = z.string().max(256).regex(/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*|\[\d+\])*$/)
  .refine(value => !value.split(".").some(key => key === "prototype" || key === "constructor"));
const step = z.enum(steps);
const progress = z.record(step, z.enum(["pending", "in_progress", "processed", "attention", "not_applicable"]));
const source = z.strictObject({
  id: text, step, title: text, url, place: text.nullable(), date: text, status: z.enum(["read", "found"]),
  scope: text.nullable(), fields: strings, note: text, type: text,
}).partial();
const sources = z.array(source);
const check = z.strictObject({ status: text, note: text, refs: strings }).partial();
const edition = z.strictObject({
  format: z.enum(["print", "ebook", "audio"]).nullable(), publisher: text.nullable(), year: z.int().nullable(),
  isbn: text.nullable(), pages: z.int().nullable(), age: text.nullable(), translators: strings,
  illustrators: strings, compilers: strings,
}).partial();

// Форма может быть неполной. Строгие требования к ответам модели и публикации
// здесь не применяем; служебные поля БД не принимаем даже во вложенных объектах.
const book = z.strictObject({
  title: text, originalTitle: text.nullable(), alternateTitles: strings, unofficialTitle: z.boolean(),
  authors: strings, authorId: id.nullable(), authorIds: z.array(id.nullable()), anonymous: z.boolean(),
  slug: text.nullable(), firstYear: z.int().nullable(), serialYears: text.nullable(), firstVolumeYear: z.int().nullable(),
  contents: z.array(z.strictObject({ title: text, year: z.int().nullable() }).partial()),
  series: z.strictObject({ id: id.nullable(), name: text, originalName: text.nullable(), type: text.nullable(),
    number: z.number().nullable(), role: text.nullable() }).partial().nullable(),
  genre: text.nullable(), genreReason: text.nullable(), tags: strings, description: text.nullable(), edition,
  ratings: z.array(z.strictObject({ site: text, score: z.number().nullable(), scale: z.number().nullable(),
    count: z.int().nullable(), method: text, date: text, ref: text, url: url.nullable() }).partial()),
  service: z.strictObject({ representation: check, restrictionsRU: check }).partial(),
}).partial();

const preferences = z.array(z.strictObject({ preference: text, reason: text }).partial());
const guide = z.strictObject({
  short_hook: text.nullable(), howToRead: text.nullable(), likes: preferences, friction: preferences, before: strings,
  // Совместимость с гидом из каталога до перехода на новые поля.
  target_audience: text, friction_points: text, not_recommended_for: text, reading_pace: text,
  difficulty: text, vibe: text, key_takeaways: strings,
}).partial();
const axis = z.strictObject({ value: z.number().nullable(), level: text, reason: text, sources }).partial();
const dna = z.strictObject({
  // Старые черновики могли унаследовать служебный analysis из каталога.
  analysis: text.nullable(), analysisPublic: z.boolean(),
  storyFocus: axis, emotionalWeight: axis, pace: axis, darkness: axis, scope: axis, complexity: axis,
  confidence: z.partialRecord(z.enum(["storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity"]), z.number()),
  genreConfidence: z.number(), source: text, knowledgeSource: text,
}).partial();
const insights = z.strictObject({
  terms: z.array(z.strictObject({ term: text, definition: text, context: text }).partial()),
  frameworks: z.array(z.strictObject({ name: text, editorialName: z.boolean(), essence: text,
    ordered: z.boolean(), steps: strings, useCase: text.nullable() }).partial()),
  practices: z.array(z.strictObject({ title: text, duration: text.nullable(), steps: strings, effect: text.nullable() }).partial()),
  evidence: z.strictObject({
    summary: text, checkedAt: text, strength: text, supports: strings, limitations: strings, critique: strings, sources,
    claims: z.array(z.strictObject({ claim: text, status: text.nullable(), basis: text, limits: text.nullable(), sources }).partial()),
  }).partial().nullable(),
  questions: strings,
}).partial();
const character = z.strictObject({
  characterId: id.nullable(), key: text, name: text, originalName: text.nullable(), aliases: strings, privateAliases: strings,
  universeSlug: text.nullable(), role: text, description: text, traits: strings, sources,
  relations: z.array(z.strictObject({ to: text, label: text }).partial()),
  quote: z.strictObject({ text, edition: text, translator: text.nullable(), source }).partial().nullable(),
}).partial();

const decision = z.strictObject({
  path, action: z.enum(["accepted", "rejected", "edited", "deferred", "confirmed"]), comment: text.optional(),
});
const json = z.json();
// В отличие от полей формы, отправленный снимок №7 уже сформирован. Разрешаем
// отчёт с некорректными предложениями: решение по каждому остаётся за редактором.
const review = z.strictObject({
  snapshot: z.custom<Snapshot & z.infer<typeof json>>(value => validateInput(7, value).length === 0, "Некорректный снимок №7"),
  report: json.optional(), decisions: z.array(decision.extend({ applied: json.optional() })).optional(),
}).refine(({ snapshot, report }) => report === undefined ||
  validateResponse(7, snapshot, JSON.stringify(report)).status !== "rejected", "Отчёт не соответствует снимку");

export const editorialPayloadSchema = z.strictObject({
  schemaVersion: z.literal(draftSchemaVersion), book, progress,
  cover: z.strictObject({ coverImageUrl: file, ogImageUrl: file, animatedCoverUrl: file, coverPage: url.nullable() }).partial(),
  guide: guide.optional(), dna: dna.optional(), insights: insights.optional(), characters: z.array(character).optional(),
  contextChain: z.array(z.strictObject({ icon: text, title: text, text, quoteKind: text, sources, hidden: z.boolean() }).partial()).optional(),
  sources: sources.optional(), notes: strings.optional(), alerts: z.partialRecord(step, strings).optional(),
  dictionary: z.array(z.strictObject({ name: text, originalName: text.nullable().optional(), aliases: strings.optional(),
    characterId: id.nullable().optional(), note: text.optional() })).optional(),
  locks: z.array(path).optional(),
  omissions: z.array(z.strictObject({
    path, reason: z.enum(["not_confirmed", "source_unavailable", "conflicting_data", "insufficient_materials",
      "edition_unknown", "not_applicable", "editor_hidden", "other"]),
    comment: text.optional(), manual: z.boolean().optional(),
  })).optional(),
  reviews: z.array(review).optional(), decisions: z.array(decision).optional(),
});

export const editorialDraftBodySchema = z.strictObject({
  expectedVersion: z.union([z.int().positive().max(2_147_483_646), z.string().regex(/^catalog:[a-f0-9]{64}$/)]),
  payload: editorialPayloadSchema,
});
export type EditorialDraftBody = z.infer<typeof editorialDraftBodySchema>;
export type EditorialPayload = z.infer<typeof editorialPayloadSchema>;

export const editorialPublishSchema = editorialDraftBodySchema.extend({
  preview: z.boolean().optional(),
  confirmation: z.strictObject({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    duplicates: z.array(z.strictObject({ id, action: z.enum(['different', 'merge']) })),
    // null — осознанное решение создать отдельного героя, а не отсутствие ответа.
    characters: z.array(z.strictObject({ key: text, characterId: id.nullable() })).max(20).optional(),
  }).optional(),
});
export type EditorialPublishInput = z.infer<typeof editorialPublishSchema>;
