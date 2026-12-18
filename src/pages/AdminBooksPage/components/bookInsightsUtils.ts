// src/pages/AdminBooksPage/components/bookInsightsUtils.ts
// Разбор и валидация смысловых блоков книги (BookInsights) в админке.
// Лимиты повторяют backend/src/modules/books/bookInsights.schema.ts.

import type { BookInsights } from "@/lib/bookApi";
import { parseAiJson } from "@/utils/aiJson";

export const EVIDENCE_STRENGTH_VALUES = [
  "подтверждено",
  "частично подтверждено",
  "спорно",
  "авторская точка зрения",
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function charLen(value: string): number {
  return [...value].length;
}

function checkString(
  value: unknown,
  label: string,
  min: number,
  max: number,
): string | null {
  if (typeof value !== "string") {
    return `${label}: ожидается строка`;
  }
  const len = charLen(value.trim());
  if (len < min || len > max) {
    return min > 0
      ? `${label}: длина должна быть от ${min} до ${max} символов (сейчас ${len})`
      : `${label}: длина не должна превышать ${max} символов (сейчас ${len})`;
  }
  return null;
}

function checkOptionalString(
  value: unknown,
  label: string,
  max: number,
): string | null {
  if (value === undefined) return null;
  if (typeof value !== "string") {
    return `${label}: ожидается строка`;
  }
  if (charLen(value.trim()) > max) {
    return `${label}: длина не должна превышать ${max} символов`;
  }
  return null;
}

function checkStringArray(
  value: unknown,
  label: string,
  opts: { minItems: number; maxItems: number; minLen: number; maxLen: number },
): string | null {
  if (!Array.isArray(value)) {
    return `${label}: ожидается массив строк`;
  }
  if (value.length < opts.minItems || value.length > opts.maxItems) {
    return opts.minItems > 0
      ? `${label}: должно быть от ${opts.minItems} до ${opts.maxItems} элементов (сейчас ${value.length})`
      : `${label}: не более ${opts.maxItems} элементов`;
  }
  for (let i = 0; i < value.length; i += 1) {
    const err = checkString(value[i], `${label}, элемент #${i + 1}`, opts.minLen, opts.maxLen);
    if (err) return err;
  }
  return null;
}

function validateTerms(value: unknown): string | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return "terms: ожидается массив";
  if (value.length > 20) return `terms: не более 20 терминов (сейчас ${value.length})`;
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    const label = `Термин #${i + 1}`;
    if (!isPlainObject(item)) return `${label}: ожидается объект`;
    const err =
      checkString(item.term, `${label}: термин`, 2, 120) ||
      checkString(item.definition, `${label}: определение`, 10, 500) ||
      checkOptionalString(item.context, `${label}: контекст`, 80);
    if (err) return err;
  }
  return null;
}

function validateFrameworks(value: unknown): string | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return "frameworks: ожидается массив";
  if (value.length > 10) return `frameworks: не более 10 фреймворков (сейчас ${value.length})`;
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    const label = `Фреймворк #${i + 1}`;
    if (!isPlainObject(item)) return `${label}: ожидается объект`;
    const err =
      checkString(item.name, `${label}: название`, 2, 120) ||
      checkString(item.essence, `${label}: суть`, 10, 500) ||
      checkStringArray(item.steps, `${label}: шаги`, {
        minItems: 1,
        maxItems: 8,
        minLen: 2,
        maxLen: 300,
      }) ||
      checkOptionalString(item.useCase, `${label}: пример применения`, 300);
    if (err) return err;
  }
  return null;
}

function validatePractices(value: unknown): string | null {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return "practices: ожидается массив";
  if (value.length > 10) return `practices: не более 10 практик (сейчас ${value.length})`;
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    const label = `Практика #${i + 1}`;
    if (!isPlainObject(item)) return `${label}: ожидается объект`;
    const err =
      checkString(item.title, `${label}: название`, 2, 120) ||
      checkOptionalString(item.duration, `${label}: длительность`, 80) ||
      checkStringArray(item.steps, `${label}: шаги`, {
        minItems: 1,
        maxItems: 10,
        minLen: 2,
        maxLen: 300,
      }) ||
      checkOptionalString(item.effect, `${label}: эффект`, 300);
    if (err) return err;
  }
  return null;
}

function validateEvidence(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (!isPlainObject(value)) return "evidence: ожидается объект или null";

  if (
    typeof value.strength !== "string" ||
    !(EVIDENCE_STRENGTH_VALUES as readonly string[]).includes(value.strength.trim())
  ) {
    return `evidence: недопустимая сила доказательств — выберите одну из: ${EVIDENCE_STRENGTH_VALUES.join(", ")}`;
  }
  const summaryErr = checkString(value.summary, "evidence: резюме", 10, 800);
  if (summaryErr) return summaryErr;

  const listErr =
    checkStringArray(value.supports ?? [], "evidence: аргументы «за»", {
      minItems: 0,
      maxItems: 10,
      minLen: 2,
      maxLen: 500,
    }) ||
    checkStringArray(value.limitations ?? [], "evidence: ограничения", {
      minItems: 0,
      maxItems: 10,
      minLen: 2,
      maxLen: 500,
    }) ||
    checkStringArray(value.critique ?? [], "evidence: критика", {
      minItems: 0,
      maxItems: 10,
      minLen: 2,
      maxLen: 500,
    });
  if (listErr) return listErr;

  const sources = value.sources ?? [];
  if (!Array.isArray(sources)) return "evidence: источники — ожидается массив";
  if (sources.length > 10) {
    return `evidence: не более 10 источников (сейчас ${sources.length})`;
  }
  for (let i = 0; i < sources.length; i += 1) {
    const src = sources[i];
    const label = `evidence: источник #${i + 1}`;
    if (!isPlainObject(src)) return `${label}: ожидается объект`;
    const titleErr = checkString(src.title, `${label}: название`, 2, 300);
    if (titleErr) return titleErr;
    if (typeof src.url !== "string" || !isValidHttpUrl(src.url.trim())) {
      return `${label}: укажите корректный URL с http:// или https://`;
    }
  }

  if (typeof value.checkedAt !== "string" || !DATE_RE.test(value.checkedAt.trim())) {
    return "evidence: дата проверки должна быть в формате ГГГГ-ММ-ДД";
  }
  return null;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function validateQuestions(value: unknown): string | null {
  if (value === undefined) return null;
  return checkStringArray(value, "questions: вопросы", {
    minItems: 0,
    maxItems: 3,
    minLen: 10,
    maxLen: 300,
  });
}

/**
 * Проверяет смысловые блоки книги (синхронно с Zod-схемой бэкенда).
 * Возвращает понятную ошибку на русском или null, если всё валидно.
 */
export function validateBookInsights(data: unknown): string | null {
  if (!isPlainObject(data)) {
    return "Ожидается JSON-объект смысловых блоков книги";
  }
  return (
    validateTerms(data.terms) ||
    validateFrameworks(data.frameworks) ||
    validatePractices(data.practices) ||
    validateEvidence(data.evidence) ||
    validateQuestions(data.questions)
  );
}

function trimOptional(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function normalizeEvidence(value: unknown): BookInsights["evidence"] | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const obj = value as Record<string, unknown>;
  const sources = Array.isArray(obj.sources)
    ? obj.sources
        .filter(isPlainObject)
        .map((src) => ({
          title: typeof src.title === "string" ? src.title.trim() : "",
          url: typeof src.url === "string" ? src.url.trim() : "",
        }))
    : [];
  return {
    strength: typeof obj.strength === "string" ? obj.strength.trim() : "",
    summary: typeof obj.summary === "string" ? obj.summary.trim() : "",
    supports: normalizeStrings(obj.supports),
    limitations: normalizeStrings(obj.limitations),
    critique: normalizeStrings(obj.critique),
    sources,
    checkedAt: typeof obj.checkedAt === "string" ? obj.checkedAt.trim() : "",
  };
}

function normalizeBookInsights(obj: Record<string, unknown>): BookInsights {
  const result: BookInsights = {};

  if (Array.isArray(obj.terms) && obj.terms.length > 0) {
    result.terms = obj.terms.filter(isPlainObject).map((item) => {
      const context = trimOptional(item.context);
      return {
        term: typeof item.term === "string" ? item.term.trim() : "",
        definition: typeof item.definition === "string" ? item.definition.trim() : "",
        ...(context !== undefined ? { context } : {}),
      };
    });
  }

  if (Array.isArray(obj.frameworks) && obj.frameworks.length > 0) {
    result.frameworks = obj.frameworks.filter(isPlainObject).map((item) => {
      const useCase = trimOptional(item.useCase);
      return {
        name: typeof item.name === "string" ? item.name.trim() : "",
        essence: typeof item.essence === "string" ? item.essence.trim() : "",
        steps: normalizeStrings(item.steps),
        ...(useCase !== undefined ? { useCase } : {}),
      };
    });
  }

  if (Array.isArray(obj.practices) && obj.practices.length > 0) {
    result.practices = obj.practices.filter(isPlainObject).map((item) => {
      const duration = trimOptional(item.duration);
      const effect = trimOptional(item.effect);
      return {
        title: typeof item.title === "string" ? item.title.trim() : "",
        ...(duration !== undefined ? { duration } : {}),
        steps: normalizeStrings(item.steps),
        ...(effect !== undefined ? { effect } : {}),
      };
    });
  }

  const evidence = normalizeEvidence(obj.evidence);
  if (evidence !== undefined) {
    result.evidence = evidence;
  }

  if (Array.isArray(obj.questions) && obj.questions.length > 0) {
    result.questions = normalizeStrings(obj.questions);
  }

  return result;
}

/**
 * Парсит и валидирует JSON смысловых блоков книги (в т.ч. из markdown-обёртки ИИ).
 */
export function parseBookInsightsJson(
  raw: string,
): { ok: true; data: BookInsights } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = parseAiJson(raw);
  } catch {
    return { ok: false, error: "Невалидный JSON: проверьте синтаксис, кавычки и скобки" };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: "Ожидается JSON-объект смысловых блоков книги" };
  }

  const validationError = validateBookInsights(parsed);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return { ok: true, data: normalizeBookInsights(parsed) };
}
