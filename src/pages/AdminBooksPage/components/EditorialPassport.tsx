import { ImagePlus } from "lucide-react";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { lines, numberOrNull } from "../editorial/fields";
import { control, Field, More, pair, secondary } from "./EditorialControls";
import { EditorialSeries } from './EditorialMatching';
import { ratingIdentity } from '../../../../backend/src/shared/editorial/ratings';

interface Props {
  data: EditorialPayload;
  change: (patch: Partial<EditorialPayload>) => void;
  upload: (file: File) => void;
}

export function EditorialPassport({ data, change, upload }: Props) {
  const { book, cover } = data;
  const edition = book.edition ?? {};
  const update = (patch: Partial<typeof book>) => change({ book: { ...book, ...patch } });
  const updateEdition = (patch: Partial<typeof edition>) => update({ edition: { ...edition, ...patch } });
  const unknown = data.omissions?.find(o => o.path === "book.edition" && o.reason === "edition_unknown");
  return (
    <>
      <div className="grid min-w-0 items-start gap-6 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <div className="order-last flex w-full items-center gap-4 sm:order-first sm:block sm:w-40 sm:space-y-3">
          <div className="grid aspect-2/3 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--ink-1)]/25 bg-[var(--bg-1)] text-[var(--ink-1)] sm:w-full">
            {cover.coverImageUrl ? <img src={cover.coverImageUrl} referrerPolicy="no-referrer" alt="Обложка книги" className="size-full object-contain" />
              : <ImagePlus size={32} strokeWidth={1.25} />}
          </div>
          <label className={`${secondary} px-2! focus-within:outline-2 sm:w-full`}>
            {cover.coverImageUrl ? "Сменить обложку" : "Загрузить обложку"}
            <input aria-label="Загрузить обложку" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
              const file = e.target.files?.[0];
              if (file) upload(file);
              e.target.value = "";
            }} />
          </label>
        </div>
        <div className="min-w-0 space-y-4">
          <Field label="Название" path="book.title" value={book.title} onChange={title => update({ title })} />
          <Field label="Авторы" path="book.authors" rows={2} hint="Каждый автор с новой строки" value={book.authors?.join("\n")} onChange={value => {
            const authors = lines(value);
            update({ authors, authorId: authors[0] === book.authors?.[0] ? book.authorId : null,
              authorIds: authors.map((name, i) => name === book.authors?.[i] ? book.authorIds?.[i] ?? null : null) });
          }} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!book.anonymous} onChange={e => update({ anonymous: e.target.checked })} />
            Анонимное произведение
          </label>
        </div>
      </div>
      <Field label="Страница издания с обложкой" type="url" path="cover.coverPage" value={cover.coverPage}
        onChange={url => change({ cover: { ...cover, coverPage: url || null } })} />
      <div className={pair}>
        <Field label="Жанр" path="book.genre" value={book.genre} onChange={genre => update({ genre })} />
        <Field label="Год первой публикации" type="number" path="book.firstYear" value={book.firstYear} onChange={v => update({ firstYear: numberOrNull(v) })} />
      </div>
      <Field label="Краткое описание" path="book.description" rows={6} value={book.description} onChange={description => update({ description })} />
      <div>
        <More title="Издание и ISBN">
          <label className="block text-sm">Формат издания
            <select className={`${control} mt-1.5`} aria-label="Формат издания" value={edition.format ?? ""}
              onChange={e => updateEdition({ format: (e.target.value || null) as typeof edition.format })}>
              <option value="">Не установлен</option><option value="print">Печатное</option>
              <option value="ebook">Электронное</option><option value="audio">Аудиокнига</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!unknown} onChange={e => change({ omissions: e.target.checked
              ? [...data.omissions ?? [], { path: "book.edition", reason: "edition_unknown", manual: true }]
              : data.omissions?.filter(o => o !== unknown) })} />
            Издание не установлено
          </label>
          <div className={pair}>
            <Field label="Издательство" path="book.edition.publisher" value={edition.publisher} onChange={publisher => updateEdition({ publisher })} />
            <Field label="ISBN" path="book.edition.isbn" value={edition.isbn} onChange={isbn => updateEdition({ isbn })} />
            <Field label="Год издания" path="book.edition.year" type="number" value={edition.year} onChange={v => updateEdition({ year: numberOrNull(v) })} />
            <Field label="Страниц" type="number" min={1} path="book.edition.pages" value={edition.pages} onChange={v => updateEdition({ pages: numberOrNull(v) })} />
            <Field label="Возрастная маркировка" path="book.edition.age" value={edition.age} onChange={age => updateEdition({ age })} />
            <Field label="Переводчики" path="book.edition.translators" rows={2} value={edition.translators?.join("\n")} onChange={v => updateEdition({ translators: lines(v) })} />
          </div>
        </More>
        {!!book.ratings?.length && <More title="Внешние оценки">
          <p className="text-sm">Сверьте балл, шкалу и число оценок на странице книги. При отложенном решении сохраняется последняя подтверждённая оценка.</p>
          {book.ratings.map((rating, index) => {
            const path = `book.ratings[${index}]`;
            const comment = ratingIdentity(data, index);
            const source = data.sources?.find(s => rating.ref && s.id === rating.ref && (s.step ?? 'passport') === 'passport');
            const action = data.decisions?.find(d => d.path === path && d.comment === comment)?.action;
            const valid = source?.url && source.status === 'read' && rating.score && rating.scale && rating.count;
            return <div className={pair} key={path}>
              <div>{source?.url ? <a className="underline" target="_blank" rel="noopener noreferrer" href={source.url}>{rating.site}</a> : rating.site}
                <p>{rating.score ?? '—'} из {rating.scale ?? '—'} · {rating.count ?? '—'} оценок · {rating.date}</p>
              </div>
              <select className={control} aria-label={`Решение по оценке ${rating.site}`} value={action ?? 'deferred'} onChange={event => {
                const value = event.target.value as 'confirmed' | 'deferred' | 'rejected';
                change({ decisions: [...(data.decisions ?? []).filter(d => d.path !== path), { path, action: value, comment }] });
              }}>
                <option value="deferred">Отложить</option><option disabled={!valid} value="confirmed">Подтверждаю оценку</option>
                <option value="rejected">Исключить из расчёта</option>
              </select>
            </div>;
          })}
        </More>}
        <More title="Другие названия, цикл и теги">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!book.unofficialTitle} onChange={e => update({ unofficialTitle: e.target.checked })} />
            Русское название неофициальное
          </label>
          <Field label="Название в оригинале" path="book.originalTitle" value={book.originalTitle} onChange={originalTitle => update({ originalTitle })} />
          <Field label="Варианты названия" path="book.alternateTitles" rows={2} value={book.alternateTitles?.join("\n")} onChange={v => update({ alternateTitles: lines(v) })} />
          <div className={pair}>
            <Field label="Цикл" path="book.series.name" value={book.series?.name} onChange={name => update({ series: { ...book.series, id: null, name } })} />
            <Field label="Номер в цикле" path="book.series.number" type="number" value={book.series?.number} onChange={v => update({ series: { ...book.series, number: numberOrNull(v) } })} />
          </div>
          <EditorialSeries key={book.series?.name} book={book} change={change} />
          <Field label="Теги" hint="По одному на строку" path="book.tags" rows={3} value={book.tags?.join("\n")} onChange={v => update({ tags: lines(v) })} />
          <Field label="Адрес книги (slug)" path="book.slug" value={book.slug} onChange={slug => update({ slug })} />
        </More>
      </div>
    </>
  );
}
