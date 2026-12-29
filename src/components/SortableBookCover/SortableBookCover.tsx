import { memo, useContext, useEffect, useRef } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookCover } from "@/ui/BookCover";
import { LandedBookContext } from "./LandedBookContext";
import { ReplaceCoverContext } from "./ReplaceCoverContext";
import { ImagePlus } from "lucide-react";
import { slamCard } from "@/utils/bookSlam";
import type { Book } from "@/types";

interface SortableBookCoverProps {
  book: Book;
  containerId: string;
  onDelete?: (bookId: string) => void;
  onEdit?: (book: Book) => void;
  onView?: (book: Book) => void;
  onQuickMove?: (book: Book) => void;
  /** Фаза 5.3: published-книги становятся ссылками на /books/{slug} (read-only просмотр) */
  linkToBook?: boolean;
}

export const SortableBookCover = memo(
  ({ book, containerId, onDelete, onEdit, onView, onQuickMove, linkToBook = false }: SortableBookCoverProps) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging, isOver } =
      useSortable({ id: `book-${book.id}`, data: { type: "book", containerId, book } });

    const style = {
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.3 : 1,
    };

    // «Тяжёлое приземление» после броска: slamCard анимирует внутренний враппер —
    // внешний див занят FLIP-трансформами dnd-kit, конфликтовать нельзя.
    // landingKey в зависимостях: повторный бросок той же книги перезапускает эффект.
    const landed = useContext(LandedBookContext);
    const replaceCover = useContext(ReplaceCoverContext);
    const isLanded = landed?.bookId === book.id;
    const landingKey = landed?.landingKey ?? 0;
    const landRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (!isLanded) return;
      const el = landRef.current;
      if (!el) return;

      const track = el.closest<HTMLElement>(".nb-book-track");
      const neighbours = track
        ? Array.from(
            track.querySelectorAll<HTMLElement>("[data-book-land-target]"),
          ).filter((n) => n !== el)
        : [];

      return slamCard(el, { surface: track, shake: track, neighbours });
    }, [isLanded, landingKey]);

    return (
      <div
        ref={setNodeRef}
        style={style}
        className={`relative select-none ${replaceCover ? '' : 'cursor-grab active:cursor-grabbing'}`}
        {...(replaceCover ? {} : { ...attributes, ...listeners })}
      >
        <div ref={landRef} data-book-land-target="" className="group/cover relative">
          <BookCover
            book={book}
            onDelete={onDelete}
            onEdit={onEdit}
            onView={onView}
            onQuickMove={onQuickMove}
            isDraggable={false}
            linkToBook={linkToBook}
          />
          {replaceCover && (
            <button
              type="button"
              data-html2canvas-ignore="true"
              className="absolute top-0 right-0 z-10 grid size-7 cursor-pointer place-items-center rounded-bl-md bg-black/80 text-white
                transition-opacity duration-150 hover:bg-black focus-visible:ring-2 focus-visible:ring-(--theme-focus)
                md:pointer-fine:opacity-0 md:pointer-fine:group-hover/cover:opacity-100 md:pointer-fine:group-focus-within/cover:opacity-100"
              aria-label={`Заменить обложку «${book.title}»`}
              title="Заменить обложку в этом тир-листе"
              onClick={event => {
                event.stopPropagation();
                replaceCover(book);
              }}
            >
              <ImagePlus size={16} aria-hidden />
            </button>
          )}
        </div>
        {isOver && !isDragging && (
          <div
            className="absolute inset-0 pointer-events-none nb-book-insert-before"
            aria-hidden="true"
          />
        )}
      </div>
    );
  },
);

SortableBookCover.displayName = "SortableBookCover";
