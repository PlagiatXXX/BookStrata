import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { sileo } from 'sileo';
import { BookCoverPlaceholder } from '@/components/BookCoverPlaceholder/BookCoverPlaceholder';
import { ReplaceCoverContext } from '@/components/SortableBookCover/ReplaceCoverContext';
import type { Book } from '@/types';
import type { ApiTierListResponse } from '@/types/api';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';
import { proxyImageUrl } from '@/utils/imageProxy';
import { useAdminBookCover } from '../hooks/useAdminBookCover';

interface Target {
  book: Book;
  expectedCoverImageUrl: string | null;
}

export function AdminBookCovers({ list, children }: { list?: ApiTierListResponse; children: ReactNode }) {
  const [target, setTarget] = useState<Target | null>(null);

  function open(book: Book) {
    if (!list) return;
    // Фиксируем исходное личное значение в момент клика, до возможного фонового обновления списка.
    const placement = [...list.tiers.flatMap(tier => tier.items), ...list.unrankedBooks]
      .find(item => String(item.book.id) === book.id);
    if (placement) setTarget({ book, expectedCoverImageUrl: placement.coverImageUrl ?? null });
  }

  return (
    <ReplaceCoverContext value={list ? open : null}>
      {children}
      {list && target && <CoverDialog list={list} {...target} onClose={() => setTarget(null)} />}
    </ReplaceCoverContext>
  );
}

const fileTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];

function CoverDialog({ list, book, expectedCoverImageUrl, onClose }: Target & {
  list: ApiTierListResponse;
  onClose: () => void;
}) {
  const upload = useAdminBookCover(list, book.id, expectedCoverImageUrl);
  const fileInput = useRef<HTMLInputElement>(null);
  const [broken, setBroken] = useState(false);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [fileError, setFileError] = useState('');
  const error = fileError || upload.error?.message;
  const locked = upload.isPending || upload.stale;

  useEffect(() => {
    const trigger = document.activeElement;
    fileInput.current?.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  function select(file: File) {
    upload.reset();
    setReady(false);
    const invalid = !fileTypes.includes(file.type) || !file.size || file.size > 5 * 1024 * 1024;
    setFileError(invalid ? 'Выберите изображение JPEG, PNG, WebP, AVIF или GIF до 5 МБ.' : '');
    setPreview(invalid ? null : { file, url: URL.createObjectURL(file) });
  }

  function save() {
    if (!preview || !ready || locked) return;
    upload.mutate(preview.file, { onSuccess: () => {
      sileo.success({ title: 'Обложка заменена в этом тир-листе' });
      onClose();
    } });
  }

  return (
    <Modal isOpen titleId="replace-cover-title" maxWidth="md" onClose={() => !upload.isPending && onClose()}>
      <div className="space-y-4 p-5 text-(--theme-text) sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 id="replace-cover-title" className="text-xl font-bold">Замена обложки</h2>
          <button type="button" aria-label="Закрыть" className="cursor-pointer p-2" disabled={upload.isPending} onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="wrap-anywhere">
          <p className="font-semibold">{book.title} · {book.author}</p>
          <p className="text-sm text-(--theme-text-muted)">{list.title} · @{list.user?.username}</p>
        </div>
        <div className="grid grid-cols-2 gap-4 text-center text-sm">
          <div className="space-y-2">
            <p>Текущая</p>
            <div className="relative mx-auto aspect-2/3 max-w-32 overflow-hidden rounded-md bg-black/5">
              {book.coverImageUrl && !broken
                ? <img src={proxyImageUrl(book.coverImageUrl)} alt="Текущая обложка" className="size-full object-contain" onError={() => setBroken(true)} />
                : <BookCoverPlaceholder />}
            </div>
          </div>
          <div className="space-y-2">
            <p>Новая</p>
            <label className="relative mx-auto flex aspect-2/3 max-w-32 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-md border border-dashed focus-within:ring-2 focus-within:ring-(--theme-focus)">
              <input ref={fileInput} type="file" aria-label="Выбрать файл" className="sr-only" disabled={locked} accept={fileTypes.join(',')}
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) select(file);
                  event.target.value = '';
                }} />
              {preview ? (
                <img key={preview.url} src={preview.url} alt="Новая обложка" className="size-full object-contain" onLoad={() => setReady(true)}
                  onError={() => { setPreview(null); setFileError('Не удалось прочитать изображение. Выберите другой файл.'); }} />
              ) : <><ImagePlus size={24} aria-hidden />Выбрать файл</>}
            </label>
          </div>
        </div>
        <p className="text-sm text-(--theme-text-muted)">Изменится только обложка этой книги в этом тир-листе.</p>
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" disabled={upload.isPending} onClick={onClose}>Отмена</Button>
          <Button type="button" variant="primary" isLoading={upload.isPending} disabled={locked || !ready} onClick={save}>Заменить обложку</Button>
        </div>
      </div>
    </Modal>
  );
}
