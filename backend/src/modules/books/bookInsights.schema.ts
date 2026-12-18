// backend/src/modules/books/bookInsights.schema.ts
// Zod-схема смысловых блоков книги (bookInsights, Json).

import { z } from "zod";
import { parseAiJson } from "../../utils/aiJson.js";

/** Допустимые значения силы доказательной базы */
export const EVIDENCE_STRENGTH_VALUES = [
  "подтверждено",
  "частично подтверждено",
  "спорно",
  "авторская точка зрения",
] as const;

const termSchema = z.object({
  term: z.string().min(2).max(120),
  definition: z.string().min(10).max(500),
  context: z.string().max(80).optional(),
});

const frameworkSchema = z.object({
  name: z.string().min(2).max(120),
  essence: z.string().min(10).max(500),
  steps: z.array(z.string().min(2).max(300)).min(1).max(8),
  useCase: z.string().max(300).optional(),
});

const practiceSchema = z.object({
  title: z.string().min(2).max(120),
  duration: z.string().max(80).optional(),
  steps: z.array(z.string().min(2).max(300)).min(1).max(10),
  effect: z.string().max(300).optional(),
});

/** URL источника: допускаются только http/https (защита от javascript:, data: и т.п.). */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const sourceUrlSchema = z
  .string()
  .url()
  .refine(isHttpUrl, { message: "URL источника должен начинаться с http:// или https://" });

const evidenceSchema = z.object({
  strength: z.enum(EVIDENCE_STRENGTH_VALUES),
  summary: z.string().min(10).max(800),
  supports: z.array(z.string().min(2).max(500)).max(10).default([]),
  limitations: z.array(z.string().min(2).max(500)).max(10).default([]),
  critique: z.array(z.string().min(2).max(500)).max(10).default([]),
  sources: z
    .array(z.object({ title: z.string().min(2).max(300), url: sourceUrlSchema }))
    .max(10)
    .default([]),
  checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const bookInsightsSchema = z.object({
  terms: z.array(termSchema).max(20).optional(),
  frameworks: z.array(frameworkSchema).max(10).optional(),
  practices: z.array(practiceSchema).max(10).optional(),
  evidence: evidenceSchema.nullable().optional(),
  questions: z.array(z.string().min(10).max(300)).max(3).optional(),
});

export type BookInsights = z.infer<typeof bookInsightsSchema>;

/** Есть ли хотя бы одна заполненная смысловая секция книги. */
export function hasBookInsightsData(
  insights: BookInsights | null | undefined,
): boolean {
  if (!insights) return false;
  const evidence = insights.evidence;
  const hasEvidence = Boolean(
    evidence &&
      (evidence.strength ||
        evidence.summary ||
        evidence.supports?.length ||
        evidence.limitations?.length ||
        evidence.critique?.length ||
        evidence.sources?.length ||
        evidence.checkedAt),
  );
  return Boolean(
    insights.terms?.length ||
      insights.frameworks?.length ||
      insights.practices?.length ||
      hasEvidence ||
      insights.questions?.length,
  );
}

export function sanitizeAndParseBookInsights(raw: string): BookInsights {
  return bookInsightsSchema.parse(parseAiJson(raw));
}
