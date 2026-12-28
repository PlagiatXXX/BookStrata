// backend/src/modules/books/externalRating.ts
// Внешний средневзвешенный рейтинг (§3.3): сначала ЛитРес / LiveLib / Читай-город /
// MyBook, только если ни у одной из них нет пригодной оценки — Goodreads и
// The StoryGraph. Группы не смешиваются. Баллы приводятся к шкале 0–10,
// взвешиваются по числу оценок, округляется только итог (до одного знака).
// Записи без подтверждённого положительного числа оценок отбрасываются.

export interface ExternalRatingSource {
  /** Название площадки в свободной форме (нормализуется при разборе) */
  platform: string;
  /** Балл в шкале площадки (например, 4.8 из 5) */
  score: number;
  /** Максимум шкалы площадки (5 или 10) */
  scale: number;
  /** Число оценок, учтённых на площадке */
  votes: number;
  /** Ссылка на страницу площадки (необязательно) */
  url?: string | null;
}

export interface ExternalRatingPlatform {
  /** Канонический ключ площадки: litres | livelib | mybook | chitai-gorod | goodreads | storygraph */
  key: string;
  /** Человеческое название для подсказки «какие площадки учтены» */
  label: string;
  score: number;
  scale: number;
  votes: number;
  /** Балл, приведённый к шкале 0–10 */
  normalized: number;
}

export interface ExternalRatingSummary {
  /** Взвешенный балл 0–10 с одним знаком после запятой */
  value: number;
  /** Сумма оценок только учтённых площадок */
  votes: number;
  /** Учтённые площадки выбранной группы */
  platforms: ExternalRatingPlatform[];
}

interface PlatformMeta {
  key: string;
  label: string;
  aliases: string[];
}

/** Приоритетная группа: русскоязычные площадки */
const PRIMARY_GROUP: PlatformMeta[] = [
  {
    key: "litres",
    label: "ЛитРес",
    aliases: ["литрес", "litres", "litres.ru", "литрес.ру", "литрес ру"],
  },
  {
    key: "livelib",
    label: "LiveLib",
    aliases: ["livelib", "live lib", "лайвлиб", "лайв либ", "лайвлиб.ру"],
  },
  {
    key: "mybook",
    label: "MyBook",
    aliases: ["mybook", "майбук", "май бук", "my book"],
  },
  {
    key: "chitai-gorod",
    label: "Читай-город",
    aliases: ["читай-город", "читай город", "читай‑город", "читайгород", "chitai-gorod.ru"],
  },
];

/** Запасная группа: международные площадки */
const FALLBACK_GROUP: PlatformMeta[] = [
  {
    key: "goodreads",
    label: "Goodreads",
    aliases: ["goodreads", "гудридс", "гуд ридс"],
  },
  {
    key: "storygraph",
    label: "The StoryGraph",
    aliases: ["the storygraph", "storygraph", "сториграф", "the story graph"],
  },
];

const GROUPS: PlatformMeta[][] = [PRIMARY_GROUP, FALLBACK_GROUP];

function findPlatformMeta(raw: string): PlatformMeta | undefined {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalized) return undefined;
  for (const group of GROUPS) {
    for (const meta of group) {
      if (meta.key === normalized) return meta;
      if (meta.aliases.includes(normalized)) return meta;
    }
  }
  return undefined;
}

function toPositiveNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function toVotes(value: unknown): number | null {
  const parsed = toPositiveNumber(value);
  if (parsed === null) return null;
  const rounded = Math.round(parsed);
  if (!Number.isSafeInteger(rounded) || rounded <= 0) return null;
  return rounded;
}

/**
 * Нормализует исходные записи площадок: оставляет только известные площадки
 * с корректным баллом, шкалой и положительным числом оценок, убирает дубли
 * (остаётся запись с большим числом оценок). Порядок — приоритет групп.
 */
export function sanitizeExternalRatingSources(
  raw: unknown,
): ExternalRatingSource[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string" && raw.trim()
      ? (() => {
          try {
            const parsed: unknown = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })()
      : [];

  const byKey = new Map<string, ExternalRatingPlatform>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const platformRaw = typeof record.platform === "string" ? record.platform : "";
    const meta = findPlatformMeta(platformRaw);
    if (!meta) continue;
    const score = toPositiveNumber(record.score);
    const scale = toPositiveNumber(record.scale);
    const votes = toVotes(record.votes);
    if (score === null || scale === null || votes === null) continue;
    if (score > scale) continue;
    const candidate: ExternalRatingPlatform = {
      key: meta.key,
      label: meta.label,
      score,
      scale,
      votes,
      normalized: roundTo2((score / scale) * 10),
    };
    const existing = byKey.get(meta.key);
    if (!existing || candidate.votes > existing.votes) {
      byKey.set(meta.key, candidate);
    }
  }

  const ordered: ExternalRatingSource[] = [];
  for (const group of GROUPS) {
    for (const meta of group) {
      const entry = byKey.get(meta.key);
      if (!entry) continue;
      ordered.push({
        platform: entry.label,
        score: entry.score,
        scale: entry.scale,
        votes: entry.votes,
      });
    }
    // Группы не смешиваем: если в приоритетной группе что-то есть — выходим
    if (ordered.length > 0) break;
  }
  return ordered;
}

/** Взвешенный балл 0–10 по одной группе площадок (или null, если данных нет) */
export function summarizeExternalRatings(
  raw: unknown,
): ExternalRatingSummary | null {
  const sources = sanitizeExternalRatingSources(raw);
  if (sources.length === 0) return null;

  let weighted = 0;
  let votes = 0;
  const platforms: ExternalRatingPlatform[] = [];
  for (const source of sources) {
    const meta = findPlatformMeta(source.platform);
    if (!meta) continue;
    const normalized = (source.score / source.scale) * 10;
    weighted += normalized * source.votes;
    votes += source.votes;
    platforms.push({
      key: meta.key,
      label: meta.label,
      score: source.score,
      scale: source.scale,
      votes: source.votes,
      normalized: roundTo2(normalized),
    });
  }
  if (votes === 0 || platforms.length === 0) return null;

  return { value: Math.round((weighted / votes) * 10) / 10, votes, platforms };
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Проверка для админки: число в диапазоне шкалы площадки */
export function isExternalRatingSource(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const meta = findPlatformMeta(
    typeof record.platform === "string" ? record.platform : "",
  );
  if (!meta) return false;
  const score = toPositiveNumber(record.score);
  const scale = toPositiveNumber(record.scale);
  if (score === null || scale === null || score > scale) return false;
  return toVotes(record.votes) !== null;
}
