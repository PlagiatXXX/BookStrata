// src/lib/seriesRoles.ts
// Роли книги в цикле: подписи и цветовые схемы бейджей (общие для страницы книги,
// страницы цикла и админки).
export const SERIES_ROLE_VALUES = [
  "main",
  "sequel",
  "prequel",
  "spin_off",
  "standalone",
  "side_story",
] as const;

export type SeriesRole = (typeof SERIES_ROLE_VALUES)[number];

export interface SeriesRoleMeta {
  label: string;
  filterLabel: string;
  badgeClass: string;
}

export const SERIES_ROLE_META: Record<SeriesRole, SeriesRoleMeta> = {
  main: {
    label: "Основная книга",
    filterLabel: "Основные",
    badgeClass: "border-amber-400/40 bg-amber-400/15 text-amber-300",
  },
  sequel: {
    label: "Сиквел",
    filterLabel: "Сиквелы",
    badgeClass: "border-emerald-400/40 bg-emerald-400/15 text-emerald-300",
  },
  prequel: {
    label: "Приквел",
    filterLabel: "Приквелы",
    badgeClass: "border-sky-400/40 bg-sky-400/15 text-sky-300",
  },
  spin_off: {
    label: "Спин-офф",
    filterLabel: "Спин-оффы",
    badgeClass: "border-violet-400/40 bg-violet-400/15 text-violet-300",
  },
  standalone: {
    label: "Самостоятельная книга",
    filterLabel: "Самостоятельные",
    badgeClass: "border-rose-400/40 bg-rose-400/15 text-rose-300",
  },
  side_story: {
    label: "Побочная история",
    filterLabel: "Побочные истории",
    badgeClass: "border-orange-400/40 bg-orange-400/15 text-orange-300",
  },
};

export function isSeriesRole(value: unknown): value is SeriesRole {
  return (
    typeof value === "string" &&
    (SERIES_ROLE_VALUES as readonly string[]).includes(value)
  );
}

export const SERIES_ROLE_OPTIONS = SERIES_ROLE_VALUES.map((value) => ({
  value,
  label: SERIES_ROLE_META[value].label,
}));

export const SERIES_ROLE_FILTER_OPTIONS = SERIES_ROLE_VALUES.map((value) => ({
  value,
  label: SERIES_ROLE_META[value].filterLabel,
}));
