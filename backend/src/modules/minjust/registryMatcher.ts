import type { Confidence } from '../../shared/minjust.js';

type Book = { title: string; author: string | null };
type Candidate = { number: number; title: string; author: string };
type Hit = { number: number; confidence: Confidence; reason: string };

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Читаем только заголовок после обозначения издания, а не все цитаты в описании.
function readTitle(material: string) {
  const label = /(?:^|[\s:,(–—-])(?:книг[аиу]|брошюр[ау]|роман|сборник|монография|учебник)(?=[\s:«"„“(–—-])/iu.exec(material);
  if (!label || label.index > 120 || /[«"„“]|стать[яи]|видео|аудиозапись|публикация/iu.test(material.slice(0, label.index))) return;
  const body = material.slice(label.index + label[0].length)
    .replace(/^\s*серии\s*[«"„“][^»"“”]+[»"“”]/iu, '');
  const start = body.search(/[«"„“]/u);
  if (start < 0 || start > 180) return;
  const before = body.slice(0, start);
  if (/издательств|на сайте|серии|журнал|под редакцией/iu.test(before)) return;

  const open = body[start];
  let depth = 1;
  for (let i = start + 1; i < body.length; i++) {
    const ch = body[i];
    if (open === '«' && ch === open) depth++;
    const closes = open === '«' ? ch === '»' : open === '"' ? ch === '"' : ch === '”' || (open === '„' && ch === '“');
    if (!closes || --depth) continue;
    const after = body.slice(i + 1, i + 200).match(/^[\s,.(—:–-]*автор(?:а|ы|ом)?[\s:–—-]+([^,;()\n]+)/iu)?.[1];
    const author = (after ?? before).replace(/автор(?:а|ы|ом)?|под названием|под наименованием/giu, '');
    return { title: body.slice(start + 1, i), author: normalize(author) };
  }
}

// В выгрузке встречаются как «А. Иванов», так и «Иванова А.А.».
function surnameForms(surname: string) {
  if (/(ий|ый|ой)$/u.test(surname)) return [surname, surname.slice(0, -2) + 'ого', surname.slice(0, -2) + 'его'];
  if (surname.endsWith('ая')) return [surname, surname.slice(0, -2) + 'ой'];
  if (surname.endsWith('а')) return [surname, surname.slice(0, -1) + 'ой', surname.slice(0, -1) + 'ы'];
  return [surname, surname + 'а', surname + 'у', surname + 'ом'];
}

function sameAuthor(author: string | null, source: string) {
  if (!author || !source) return false;
  const names = normalize(author).split(' ');
  const surname = names.at(-1)?.length === 1 || author.includes(',') ? names.shift() : names.pop();
  if (!surname || surname.length < 2) return false;
  const words = source.split(' ');
  const forms = surnameForms(surname);
  const pos = words.findIndex(word => forms.includes(word));
  if (pos < 0) return false;
  const given = pos === 0 ? words.slice(1) : words.slice(0, pos);
  return names.every((name, i) => {
    const other = given[i];
    if (!other) return true;
    if (name.length === 1 || other.length === 1) return name[0] === other[0];
    return name === other || name + 'а' === other || name.slice(0, -1) + 'я' === other;
  });
}

function titleKeys(title: string) {
  const full = normalize(title);
  const main = normalize(title.split(/[:：]|\s+[—–-]\s+/, 1)[0] ?? '');
  return main !== full && main.length >= 8 && main.includes(' ') ? [full, main] : [full];
}

export function buildRegistryIndex(records: ReadonlyMap<number, string>) {
  const index = new Map<string, Candidate[]>();
  for (const [number, material] of records) {
    const entry = readTitle(material);
    if (!entry) continue;
    const keys = titleKeys(entry.title);
    const title = keys[0];
    if (!title) continue;
    for (const key of keys) {
      const bucket = index.get(key) ?? [];
      bucket.push({ number, title, author: entry.author });
      index.set(key, bucket);
    }
  }

  return (book: Book): Hit[] => {
    const keys = titleKeys(book.title);
    const title = keys[0];
    if (!title) return [];
    const hits = new Map<number, Hit>();
    for (const key of keys) {
      for (const candidate of index.get(key) ?? []) {
        const { number, author } = candidate;
        if (hits.has(number)) continue;
        const exact = title === candidate.title;
        if (sameAuthor(book.author, author)) {
          hits.set(number, { number, confidence: exact ? 'high' : 'low',
            reason: exact ? 'Совпали название и автор' : 'Совпали основная часть названия и автор' });
        } else if (exact && title.length >= 8 && (title.includes(' ') || title.length >= 12)) {
          hits.set(number, { number, confidence: 'medium', reason: 'Совпало название, автор не подтверждён' });
        }
      }
    }
    return [...hits.values()];
  };
}
