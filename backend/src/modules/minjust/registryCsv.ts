import { parse } from 'csv-parse/sync';

export const MAX_CSV_BYTES = 6 * 1024 * 1024;
export class RegistryInputError extends Error {}

const excluded = /^(?:(?:материалы?|запись)\s+)?исключ[ёе]н(?:ы|а|о)?(?=$|[\s.,;(])/iu;

function decode(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1251').decode(buffer);
  }
}

function validDate(value: string): boolean {
  if (!value) return true; // В ранних записях даты включения нет.
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return false;
  const iso = value.split('.').reverse().join('-');
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso);
}

export function parseRegistryCsv(buffer: Buffer): Map<number, string> {
  if (buffer.length > MAX_CSV_BYTES) throw new RegistryInputError('Максимальный размер CSV — 6 МБ.');
  let rows: string[][];
  try {
    rows = parse(decode(buffer), {
      delimiter: ';', record_delimiter: ['\r\n', '\n', '\r'], bom: true,
      skip_empty_lines: true, max_record_size: 64 * 1024,
    });
  } catch {
    throw new RegistryInputError('Не удалось разобрать CSV. Скачайте исходную выгрузку Минюста заново.');
  }
  const header = rows.shift()?.map(s => s.trim());
  if (header?.length !== 3 || header[0] !== '#' || header[1] !== 'Материал' || !header[2]?.startsWith('Дата включения')) {
    throw new RegistryInputError('Не найден заголовок федерального списка Минюста.');
  }

  const result = new Map<number, string>();
  const seen = new Set<number>();
  for (const [index, row] of rows.entries()) {
    const [key, material, date] = row.map(s => s.trim());
    const number = Number(key);
    if (!key || !/^[1-9]\d*$/.test(key) || number > 2147483647 || seen.has(number) ||
        !material || material.includes('\0') || date === undefined || !validDate(date)) {
      throw new RegistryInputError(`Проверьте запись ${index + 1}: неверные поля или повтор номера.`);
    }
    seen.add(number);
    if (!excluded.test(material)) result.set(number, material);
  }
  if (!result.size) throw new RegistryInputError('В CSV нет действующих записей.');
  return result;
}
