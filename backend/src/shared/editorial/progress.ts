import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";

type Progress = EditorialPayload["progress"];
export type Section = keyof Progress;
export type Status = Progress[Section];

export const titles = {
  passport: "Паспорт книги", guide: "Читательский гид", dna: "Книжный ДНК",
  chain: "За страницами книги", insights: "Смысловые блоки", characters: "Персонажи",
  review: "Независимая проверка",
} satisfies Record<Section, string>;
export const sections = Object.keys(titles) as Section[];
export const statuses = {
  pending: "Не начат", in_progress: "В работе", attention: "Требует внимания",
  processed: "Обработан", not_applicable: "Неприменимо",
} satisfies Record<Status, string>;
export const axes = {
  storyFocus: "Сюжетность", emotionalWeight: "Эмоциональная нагрузка", pace: "Темп",
  darkness: "Мрачность", scope: "Масштаб", complexity: "Сложность",
};
export const axisKeys = Object.keys(axes) as (keyof typeof axes)[];

export function dnaCount(data: EditorialPayload) {
  return axisKeys.filter(key => data.dna?.[key]?.value != null).length;
}

export function isFinished(status: Status) {
  return status === "processed" || status === "not_applicable";
}

export function firstUnfinished(progress: Progress): Section {
  return sections.find(key => !isFinished(progress[key])) ?? "review";
}

export function sectionPath(section: Section) {
  if (section === "passport") return "book";
  if (section === "chain") return "contextChain";
  if (section === "review") return "reviews";
  return section;
}

function hasContent(value: unknown): boolean {
  if (typeof value === "string") return !!value.trim();
  if (typeof value === "number") return true;
  return !!value && typeof value === "object" && Object.values(value).some(hasContent);
}

// Подсказка по содержимому; решение редактора хранится отдельно в progress.
export function suggestedStatus(data: EditorialPayload, section: Section): Status {
  const key = sectionPath(section);
  if (data.alerts?.[section]?.length) return "attention";
  if (section === "review") return data.reviews?.at(-1)?.report ? "processed" : "attention";
  const omissions = data.omissions?.filter(o => o.path === key || o.path.startsWith(`${key}.`) || o.path.startsWith(`${key}[`));
  const whole = omissions?.find(o => o.path === key);
  if (whole?.reason === "not_applicable") return "not_applicable";
  if (section === "chain" && !data.contextChain?.length && (!omissions?.length || whole) &&
    !omissions?.some(o => o.reason === "conflicting_data")) return "processed";
  if (whole || omissions?.some(o => o.reason === "conflicting_data")) return "attention";
  if (section === "dna") return dnaCount(data) === 6 ? "processed" : "attention";
  if (section === "chain") return data.contextChain?.some(item => item.text?.trim()) ? "processed" : "attention";
  if (section === "characters") return data.characters?.some(item => item.name?.trim()) ? "processed" : "attention";
  return hasContent(data[key]) ? "processed" : "attention";
}

export function editSection(data: EditorialPayload, section: Section, patch: Partial<EditorialPayload>): EditorialPayload {
  const progress = { ...data.progress };
  if (progress[section] === "pending") progress[section] = "in_progress";
  if (isFinished(progress[section])) progress[section] = "attention";
  if (section !== "review" && isFinished(progress.review)) progress.review = "attention";
  return { ...data, ...patch, progress };
}
