/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  X,
  Star,
  FileText,
  Calendar,
  BookOpen,
  Check,
  Heart,
  ExternalLink,
  Edit2,
  Trash2,
  Inbox,
} from "lucide-react";
import { Modal } from "@/ui/Modal";
import { Button } from "@/ui/Button";
import type { Tier } from "@/types";
import { UNRANKED_AREA_ID } from "@/constants/dnd";
import type { BookRatingsResult } from "@/lib/ratingsApi";
import { getBookRatings } from "@/lib/ratingsApi";
import { useBookshelf } from "@/hooks/useBookshelf";
import type { ShelfStatus } from "@/lib/shelfApi";
import { proxyImageUrl } from "@/utils/imageProxy";
import { BookCoverPlaceholder } from "@/components/BookCoverPlaceholder/BookCoverPlaceholder";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { RetryableImage } from "@/ui/RetryableImage";
import { sileo } from "sileo";

export interface BookViewModalProps {
  book: any | null;
  isOpen: boolean;
  onClose: () => void;
  onAdd?: (book: any) => void;
  isAdding?: boolean;
  isReadOnly?: boolean;
  className?: string;
  hideThoughts?: boolean;
  /** Для published-книг: ?from= в ссылке на страницу книги (крошки тир-листа) */
  tierListId?: string;
  /** Полки тир-листа для быстрого переноса книги прямо из модалки редактора */
  tiers?: Tier[];
  currentTierId?: string | null;
  onMoveToTier?: (bookId: string, destContainer: string) => void;
  onEdit?: (book: any) => void;
  onDelete?: (bookId: string) => void;
}

const sectionTitleClass =
  "mb-3 block text-[11px] font-bold uppercase tracking-[0.14em] text-(--theme-accent-primary)";

function StarDisplay({ value, size = 16 }: { value: number; size?: number }) {
  const stars = [];
  const normalized = value / 2;

  for (let i = 0; i < 5; i++) {
    const fill = Math.min(1, Math.max(0, normalized - i));
    stars.push(
      <span
        key={i}
        className="relative inline-block"
        style={{ width: size, height: size }}
      >
        <Star
          size={size}
          className="absolute inset-0 text-(--theme-text-muted)/40"
        />
        <span
          className="absolute inset-0 overflow-hidden"
          style={{ width: `${fill * 100}%` }}
        >
          <Star size={size} className="text-amber-400" fill="#fbbf24" />
        </span>
      </span>,
    );
  }

  return <span className="inline-flex items-center gap-0.5">{stars}</span>;
}

export const BookViewModal: React.FC<BookViewModalProps> = ({
  book,
  isOpen,
  onClose,
  onAdd,
  isAdding = false,
  isReadOnly = false,
  hideThoughts = false,
  className = "",
  tierListId,
  tiers,
  currentTierId,
  onMoveToTier,
  onEdit,
  onDelete,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [imageError, setImageError] = useState(false);
  const [apiRatings, setApiRatings] = useState<BookRatingsResult | null>(null);
  const { shelf, toggleStatus } = useBookshelf();

  // Статус книги в «Моей полке» (read / want_to_read / null)
  const currentStatus: ShelfStatus | null = book
    ? (shelf[book.id] ?? null)
    : null;

  const handleToggleStatus = (status: ShelfStatus) => {
    if (!book) return;
    const isRemoving = currentStatus === status;
    // Для книг коллекций (строковые id) сервер создаёт Book по этим данным
    toggleStatus(book.id, status, {
      title: book.title,
      author: book.author || book.author_name,
      coverImageUrl:
        book.coverImageUrl ||
        book.image_url ||
        book.cover_image_url ||
        book.coverUrlLarge ||
        book.coverUrl,
      genre: book.genre,
      description: book.description,
      slug: book.slug ?? undefined,
    });
    sileo.success({
      title: isRemoving ? "Отметка снята" : "Добавлено в полку",
      description: isRemoving
        ? `«${book.title}» убрана из полки`
        : `«${book.title}» — ${
            status === "read" ? "прочитано" : "в планах прочитать"
          }`,
      duration: 3000,
    });
  };

  // Рейтинг для отображения: из данных книги (коллекции) или с сервера
  const displayRating =
    book?.rating != null
      ? { count: 0, averages: {}, overall: book.rating }
      : apiRatings;

  // При открытии модалки всегда скроллим контент вверх
  useEffect(() => {
    if (isOpen) {
      scrollRef.current?.scrollTo(0, 0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !book) return;

    // Если рейтинг уже есть в книге — API не нужен
    if (book.rating != null) return;

    const bookIdNum = Number(book.id);
    if (!Number.isFinite(bookIdNum)) return;

    getBookRatings(bookIdNum)
      .then((result) => {
        setApiRatings(result);
      })
      .catch(() => {
        /* ignore */
      });
  }, [isOpen, book]);

  if (!book) return null;

  const isSearchPreview = !!onAdd;

  const coverUrl = proxyImageUrl(
    book.coverImageUrl ||
      book.image_url ||
      book.cover_image_url ||
      book.coverUrlLarge ||
      book.coverUrl,
  );

  const pages = book.numberOfPages ?? book.number_of_pages ?? book.pageCount;
  const year = book.publishYear ?? book.publish_year;

  /** Перенос книги в полку тир-листа: действие + подтверждение + закрытие */
  const moveToTier = (destContainer: string, destTitle: string) => {
    onMoveToTier?.(String(book.id), destContainer);
    sileo.success({
      title: "Книга перемещена",
      description: `«${book.title}» → «${destTitle}»`,
      duration: 2500,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="2xl"
      titleId="book-view-title"
      className={className}
    >
      <div
        ref={scrollRef}
        className="max-h-[90dvh] overflow-y-auto nb-heavy-border bg-(--theme-surface-3) text-(--theme-text)"
      >
        <div className="relative border-b-(--theme-border-width) border-(--theme-border) p-4 sm:p-6">
          <button
            onClick={onClose}
            className="absolute right-3 top-3 cursor-pointer rounded-sm nb-heavy-border bg-(--theme-surface-4) p-1 text-(--theme-text) transition-colors hover:border-(--theme-accent-primary) hover:text-(--theme-accent-primary) focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none sm:right-4 sm:top-4"
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
          <h3
            id="book-view-title"
            className="pr-10 text-base font-black leading-tight sm:pr-12 sm:text-xl md:text-2xl"
          >
            {book.title}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-(--theme-text-muted) sm:text-sm">
            {book.authorSlug ? (
              <Link
                to={`/authors/${book.authorSlug}`}
                className="underline-offset-2 transition-colors hover:text-(--theme-accent-primary) hover:underline focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus-visible:outline-none"
              >
                {book.author || book.author_name || "Автор неизвестен"}
              </Link>
            ) : (
              <span>{book.author || book.author_name || "Автор неизвестен"}</span>
            )}
            {book.authorSlug && (
              <Link
                to={`/authors/${book.authorSlug}`}
                className="text-[10px] font-normal text-(--theme-text-muted)/80 transition-colors hover:text-(--theme-accent-primary) hover:underline underline-offset-2 focus-visible:rounded-xs focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus-visible:outline-none sm:text-[11px]"
              >
                ещё от автора →
              </Link>
            )}
          </p>
          {book.genre && (
            <p className="mt-1 text-xs text-(--theme-accent-primary)">
              {book.genre}
            </p>
          )}
          {book.tags && book.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {book.tags.map((tag: string) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-(--theme-accent-primary)/30 bg-(--theme-accent-primary)/10 px-2 py-0.5 text-[10px] font-medium text-(--theme-accent-primary)"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid gap-5 sm:gap-6 sm:grid-cols-[120px_minmax(0,1fr)] lg:grid-cols-[140px_minmax(0,1fr)]">
            <div className="flex flex-col items-center gap-2 sm:gap-3">
              {coverUrl && !imageError ? (
                <RetryableImage
                  src={coverUrl}
                  alt={book.title}
                  onError={() => setImageError(true)}
                  className="w-28 sm:w-full aspect-2/3 nb-heavy-border object-cover shadow-lg"
                />
              ) : (
                <div className="w-28 sm:w-full aspect-2/3 border-2 border-(--theme-surface-2) overflow-hidden">
                  <BookCoverPlaceholder />
                </div>
              )}

              {displayRating && (
                <div className="flex flex-col items-center gap-0.5">
                  <StarDisplay value={displayRating.overall} />
                  <span className="text-[11px] text-(--theme-text-muted)">
                    {displayRating.overall.toFixed(1)}
                  </span>
                </div>
              )}

              {/* Компактные метаданные: страницы и год всегда под обложкой */}
              {isSearchPreview && (
                <div className="w-full space-y-1.5 mt-1">
                  {pages != null && (
                    <div className="flex items-center gap-2 text-xs text-(--theme-text-muted)">
                      <FileText
                        size={12}
                        className="shrink-0 text-(--theme-accent-primary)"
                      />
                      <span>{pages} стр.</span>
                    </div>
                  )}
                  {year != null && (
                    <div className="flex items-center gap-2 text-xs text-(--theme-text-muted)">
                      <Calendar
                        size={12}
                        className="shrink-0 text-(--theme-accent-primary)"
                      />
                      <span>{year} г.</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 sm:gap-5">
              {!isSearchPreview && !isReadOnly && tiers && tiers.length > 0 && onMoveToTier && (
                <div>
                  <span className={sectionTitleClass}>Поставить на полку</span>
                  <div className="flex flex-wrap gap-2">
                    {tiers.map((tier) => {
                      const isCurrent = currentTierId === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          disabled={isCurrent}
                          onClick={() => moveToTier(tier.id, tier.title)}
                          className={`inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-xs font-bold nb-heavy-border transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none sm:min-h-0 ${
                            isCurrent
                              ? "bg-(--theme-surface-2) text-(--theme-text-muted) opacity-75 cursor-default"
                              : "bg-(--theme-surface-4) text-(--theme-text) hover:border-(--theme-accent-primary) active:scale-[0.98] cursor-pointer"
                          }`}
                        >
                          <span
                            className="size-3 shrink-0 border border-black/30"
                            style={{ backgroundColor: tier.color }}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 wrap-break-word">{tier.title}</span>
                          {isCurrent && (
                            <Check
                              size={12}
                              className="text-(--theme-accent-primary) shrink-0"
                            />
                          )}
                        </button>
                      );
                    })}
                    {currentTierId && currentTierId !== UNRANKED_AREA_ID && (
                      <button
                        type="button"
                        onClick={() => moveToTier(UNRANKED_AREA_ID, "Без рейтинга")}
                        className="inline-flex min-h-11 max-w-full items-center gap-1.5 px-3 py-1.5 text-xs font-semibold nb-heavy-border bg-(--theme-surface-2) text-(--theme-text-muted) hover:text-(--theme-text) hover:border-(--theme-accent-primary) transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none sm:min-h-0"
                      >
                        <Inbox size={13} />
                        <span>Без рейтинга</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isSearchPreview ? (
                <p className="text-sm leading-relaxed text-(--theme-text-muted)">
                  Нажмите «Добавить», чтобы включить книгу в тир-лист
                </p>
              ) : (
                <>
                  {book.description && (
                    <div>
                      <span className={sectionTitleClass}>Описание</span>
                      <p className="text-sm leading-relaxed text-(--theme-text)/90">
                        {book.description}
                      </p>
                    </div>
                  )}

                  {!hideThoughts && book.thoughts && (
                    <div>
                      <span
                        className={`${sectionTitleClass} flex items-center gap-2`}
                      >
                        <BookOpen size={14} />
                        Мысли о книге
                      </span>
                      <div className="border-l-4 border-(--theme-accent-primary) bg-(--theme-surface-4) p-4">
                        <p className="text-sm leading-relaxed text-(--theme-text)">
                          {book.thoughts}
                        </p>
                      </div>
                    </div>
                  )}

                  {!book.description && !book.thoughts && (
                    <p className="py-6 text-center text-sm text-(--theme-text-muted)">
                      Нет описания и мыслей
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t-(--theme-border-width) border-(--theme-border) px-5 py-3">
          {/* Кнопки статусов «Моей полки» (при клике по активному — снимают отметку) */}
          <div className="mr-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <span className="w-full text-[10px] font-bold uppercase tracking-[0.14em] text-(--theme-text-muted) sm:mr-1 sm:w-auto">
              Моя полка
            </span>
            <Button
              onClick={() => handleToggleStatus("read")}
              variant={currentStatus === "read" ? "outline" : "ghost"}
              size="sm"
              className={`text-xs font-black focus-visible:ring-2 focus-visible:ring-(--theme-focus) ${
                currentStatus === "read"
                  ? "border-(--theme-success) bg-(--theme-success) text-white hover:border-(--theme-success)! hover:bg-(--theme-success)! hover:text-white! shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]"
                  : "text-(--theme-text-muted) hover:text-(--theme-success)"
              }`}
              title={
                currentStatus === "read"
                  ? "Убрать отметку"
                  : "Отметить как прочитанное"
              }
              aria-label={
                currentStatus === "read"
                  ? "Убрать отметку прочитанного"
                  : "Отметить книгу как прочитанную"
              }
            >
              <Check size={14} fill="currentColor" />
              {currentStatus === "read" ? "Прочитал" : "Прочитал?"}
            </Button>
            <Button
              onClick={() => handleToggleStatus("want_to_read")}
              variant={currentStatus === "want_to_read" ? "outline" : "ghost"}
              size="sm"
              className={`text-xs font-black focus-visible:ring-2 focus-visible:ring-(--theme-focus) ${
                currentStatus === "want_to_read"
                  ? "border-(--theme-accent-secondary) bg-(--theme-accent-secondary) text-white hover:border-(--theme-accent-secondary)! hover:bg-(--theme-accent-secondary)! hover:text-white! shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]"
                  : "text-(--theme-text-muted) hover:text-(--theme-accent-secondary)"
              }`}
              title={
                currentStatus === "want_to_read"
                  ? "Убрать из планов"
                  : "Добавить в «Хочу прочитать»"
              }
              aria-label={
                currentStatus === "want_to_read"
                  ? "Убрать из планов"
                  : "Добавить в «Хочу прочитать»"
              }
            >
              <Heart size={14} fill="currentColor" />
              {currentStatus === "want_to_read" ? "В планах" : "Хочу прочитать"}
            </Button>
          </div>
          {!isSearchPreview && !isReadOnly && onEdit && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onClose();
                onEdit(book);
              }}
              className="md:hidden text-xs font-bold text-(--theme-text-muted) hover:text-(--theme-accent-primary) focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
              aria-label="Редактировать"
            >
              <Edit2 size={14} />
              Редактировать
            </Button>
          )}
          {!isSearchPreview && !isReadOnly && onDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onClose();
                onDelete(String(book.id));
              }}
              className="md:hidden text-xs font-bold text-(--theme-accent-secondary) hover:bg-(--theme-accent-secondary)/10 focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
              aria-label="Удалить книгу"
            >
              <Trash2 size={14} />
              Удалить
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={onClose}
            className="text-sm focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
          >
            Закрыть
          </Button>
          {!isSearchPreview && book.status === "published" && book.slug && (
            <Link
              to={`/books/${book.slug}${tierListId ? `?from=${tierListId}` : ""}`}
              onClick={rememberBookReturnScroll}
              className="inline-flex items-center gap-1.5 rounded-md border border-(--theme-accent-primary)/40 bg-(--theme-accent-primary)/10 px-3 py-2 text-sm font-bold text-(--theme-accent-primary) transition-colors hover:bg-(--theme-accent-primary)/20 focus-visible:ring-2 focus-visible:ring-(--theme-focus) outline-none"
              aria-label="Открыть страницу книги"
            >
              <ExternalLink size={14} />
              Страница книги
            </Link>
          )}
          {onAdd && (
            <Button
              isLoading={isAdding}
              onClick={() => onAdd(book)}
              size="sm"
              className="bg-(--theme-accent-primary) text-(--theme-on-accent) hover:bg-(--theme-accent-primary)/85 text-xs font-black focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
              aria-label="Добавить в тир-лист"
            >
              Добавить
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};
