import { createContext } from "react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { axes, axisKeys, type Section } from "./progress";

export const LockContext = createContext<{ locks: string[]; toggle: (path: string) => void } | null>(null);

export function lines(value: string) {
  return value ? value.split("\n") : [];
}

export function numberOrNull(value: string) {
  return value === "" ? null : Number(value);
}

interface FieldError { section: Section; message: string }

// Поля соседних разделов размонтированы: ограничения ввода проверяем до PUT.
export function checkFields(data: EditorialPayload): FieldError | undefined {
  function invalidUrl(value?: string | null) {
    if (!value) return false;
    if (!URL.canParse(value)) return true;
    const url = new URL(value);
    return !["http:", "https:"].includes(url.protocol) || !!url.username || !!url.password;
  }
  if (invalidUrl(data.cover.coverPage)) {
    return { section: "passport", message: "Страница издания с обложкой: укажите адрес http:// или https:// без учётных данных." };
  }
  const { firstYear, edition } = data.book;
  if ([firstYear, edition?.year].some(value => value != null && !Number.isInteger(value))) {
    return { section: "passport", message: "Укажите год целым числом." };
  }
  if (edition?.pages != null && (!Number.isInteger(edition.pages) || edition.pages < 1)) {
    return { section: "passport", message: "Издание и ISBN: укажите целое число страниц больше нуля." };
  }
  for (const key of axisKeys) {
    const value = data.dna?.[key]?.value;
    if (value != null && (!Number.isInteger(value) || value < 0 || value > 100)) {
      return { section: "dna", message: `${axes[key]}: укажите целую оценку от 0 до 100 или оставьте поле пустым.` };
    }
  }
  const source = data.sources?.find(item => invalidUrl(item.url));
  if (source) return { section: source.step ?? "passport", message: "Источники раздела: укажите адрес http:// или https:// без учётных данных." };
}

// Пути в снимках проверок относятся к старой редакции и не меняются.
export function shiftPaths(data: EditorialPayload, list: string, removed: number) {
  function shift(path: string) {
    if (!path.startsWith(`${list}[`)) return path;
    const end = path.indexOf("]", list.length);
    const index = Number(path.slice(list.length + 1, end));
    if (index === removed) return null;
    return index > removed ? `${list}[${index - 1}]${path.slice(end + 1)}` : path;
  }
  function remap<T extends { path: string }>(items?: T[]) {
    return items?.flatMap(item => {
      const path = shift(item.path);
      return path ? [{ ...item, path }] : [];
    });
  }
  return {
    locks: data.locks?.flatMap(path => shift(path) ?? []),
    omissions: remap(data.omissions), decisions: remap(data.decisions),
  };
}
