import type { EditorialPayload } from "../../modules/admin-books/editorialDraft.schema.js";
import { sectionPath, type Section } from "./progress.js";

const labels: Record<string, string> = {
  "book.originalTitle": "Название в оригинале", "book.firstYear": "Год первой публикации",
  "book.firstVolumeYear": "Год первого тома", "book.serialYears": "Годы публикации",
  "book.contents": "Состав сборника", "book.series": "Цикл", "book.series.number": "Номер в цикле",
  "book.genre": "Жанр", "book.genreReason": "Обоснование жанра", "book.tags": "Теги",
  "book.description": "Краткое описание", "book.edition": "Издание", "book.edition.format": "Формат издания",
  "book.edition.publisher": "Издательство", "book.edition.year": "Год издания", "book.edition.isbn": "ISBN",
  "book.edition.pages": "Страниц", "book.edition.age": "Возрастная маркировка", "book.edition.translators": "Переводчики",
  "book.edition.illustrators": "Иллюстраторы", "book.edition.compilers": "Составители",
  "guide.short_hook": "Вводная фраза", "guide.howToRead": "Как читать", "guide.before": "Что знать до чтения",
  "guide.likes": "Кому понравится", "guide.friction": "Что может помешать", "dna.analysis": "Анализ",
  contextChain: "Факты и цитаты", "insights.terms": "Термины", "insights.frameworks": "Подходы",
  "insights.practices": "Практики", "insights.evidence": "Доказательства", "insights.questions": "Вопросы",
  characters: "Персонажи и связи",
};

function isEmpty(value: unknown): boolean {
  if (value == null || typeof value === "string" && !value.trim()) return true;
  return typeof value === "object" && Object.values(value).every(isEmpty);
}

export function currentOmission(data: EditorialPayload, path: string) {
  if (!/^(book|guide|dna|contextChain|insights|characters)(?:\.|\[|$)/.test(path)) return false;
  if (/\.(service|privateAliases|sources|slug|ratings)(?:\.|\[|$)/.test(path)) return false;
  let value: unknown = data;
  for (const key of path.replace(/\[(\d+)\]/g, ".$1").split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) {
      // Пропущенные поля неполного черновика эквивалентны null; удалённые строки — нет.
      const character = /^characters\[(\d+)\]\.(quote|originalName)$/.exec(path);
      return Object.hasOwn(labels, path) || !!(character && data.characters?.[Number(character[1])]);
    }
    value = (value as Record<string, unknown>)[key];
  }
  return isEmpty(value);
}

export function omissionOptions(data: EditorialPayload, section: Section) {
  const root = sectionPath(section);
  const options = Object.entries(labels).filter(([path]) => path === root || path.startsWith(`${root}.`));
  if (section === "characters") data.characters?.forEach((hero, i) => {
    const name = hero.name || `Персонаж ${i + 1}`;
    options.push([`characters[${i}].quote`, `${name}: реплика`], [`characters[${i}].originalName`, `${name}: оригинальное имя`]);
  });
  return options.filter(([path]) => currentOmission(data, path) && !data.omissions?.some(o => o.path === path));
}
