import type { EditorialPayload } from "@/lib/adminBooksApi";
import type { Section } from "../../../../shared/editorial/validate";
import { labels } from "./fieldLabels";
import { axes } from "./progress";

export const titles: Record<Section, string> = { book: "Паспорт и описание", guide: "Гид по чтению", dna: "Книжный ДНК",
  contextChain: "За страницами книги", insights: "Смысловые блоки", characters: "Персонажи и связи" };

const names: Record<string, string> = {
  ...titles, "book.series.name": "Название цикла", "book.series.number": "Номер в цикле", "book.series.type": "Тип цикла",
  "book.service.representation.status": "Статус репрезентации", "book.service.restrictionsRU.status": "Статус ограничений в РФ",
  "book.alternateTitles": "Варианты названия", "book.unofficialTitle": "Неофициальное название",
  "book.anonymous": "Анонимное произведение", "book.series.originalName": "Оригинальное название цикла",
};

function part(key: string) {
  return key.replace(/^(\w+)(?:\[(\d+)\])?$/, (_, name: string, index?: string) =>
    `${labels[name] ?? name}${index === undefined ? "" : ` ${Number(index) + 1}`}`);
}

// Индексы замечаний относятся к снимку, не к текущему порядку элементов в черновике.
// Исключение — факты, для которых reviewOverview уже пересчитал путь.
export function reviewEntities(data: EditorialPayload, revision?: string) {
  const card = revision && data.reviews?.find(record => record.snapshot.revision === revision)?.snapshot.card;
  if (card) return {
    book: card[0].book, insights: card[4].insights, characters: card[5].characters, contextChain: data.contextChain,
  } as Pick<EditorialPayload, "book" | "insights" | "characters" | "contextChain">;
  return data;
}

type Entities = ReturnType<typeof reviewEntities>;

export function characterField(path: string, { characters = [] }: Entities) {
  const match = /^characters\[(\d+)\](?:\.relations\[(\d+)\])?/.exec(path);
  if (!match) return;
  const hero = characters[Number(match[1])];
  const to = match[2] && hero?.relations?.[Number(match[2])]?.to;
  const target = to ? characters.find(item => item.key === to) : undefined;
  return { hero, target, prefix: match[0], name: hero?.name || `Персонаж ${Number(match[1]) + 1}`,
    destination: match[2] ? target?.name || `Связь ${Number(match[2]) + 1}` : undefined };
}

function fieldParts(path: string, data: Entities): string[] {
  if (names[path]) return [names[path]];
  const character = characterField(path, data);
  if (character) {
    const { name, destination, prefix } = character;
    const rest = path.slice(prefix.length).split(".").filter(Boolean).map(part);
    return [destination ? `${name} → ${destination}` : name, ...rest];
  }
  const match = /^(book\.ratings|insights\.terms|insights\.frameworks|insights\.practices|contextChain)\[(\d+)\]/.exec(path);
  if (match) {
    const i = Number(match[2]);
    const subjects: Record<string, string | undefined> = {
      "book.ratings": `Рейтинг · ${data.book.ratings?.[i]?.site || i + 1}`,
      "insights.terms": data.insights?.terms?.[i]?.term, "insights.frameworks": data.insights?.frameworks?.[i]?.name,
      "insights.practices": data.insights?.practices?.[i]?.title, contextChain: data.contextChain?.[i]?.title,
    };
    const subject = subjects[match[1]] || part(match[0].split(".").at(-1)!);
    return [subject, ...path.slice(match[0].length).split(".").filter(Boolean).map(part)];
  }
  const [root, key, ...rest] = path.split(".");
  if (root === "dna" && Object.hasOwn(axes, key)) return [axes[key as keyof typeof axes], ...rest.map(part)];
  if (root === "book" && key === "service" && rest.length) return rest.map(part);
  return [key ?? root, ...rest].map(part);
}

export function reviewLabel(path: string, data: Entities) {
  return fieldParts(path, data).join(" · ");
}

export function checkedFields(revisions: Record<string, string>, data: EditorialPayload) {
  const groups = new Map<string, string[]>();
  for (const [path, revision] of Object.entries(revisions)) {
    const [first, ...rest] = fieldParts(path, reviewEntities(data, revision));
    const group = rest.length ? first : "";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(rest.length ? rest.join(" · ") : first);
  }
  return groups;
}
