import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";

export interface AdventCalendarProps {
  /** Книги подборки в порядке полки */
  books: Book[];
  /** slug'и отмеченных на полке книг пользователя — их окошки открыты */
  savedSlugs: ReadonlySet<string>;
  onSelectBook: (book: Book) => void;
}

/**
 * Книжный адвент-календарь рождественской подборки: окошки открываются
 * по мере того, как читатель добавляет книги на свою полку (slugShelf).
 * Клик по окошку в любом состоянии открывает книгу.
 */
export function AdventCalendar({ books, savedSlugs, onSelectBook }: AdventCalendarProps) {
  const openedCount = books.filter((b) => b.slug && savedSlugs.has(b.slug)).length;
  const percent = books.length > 0 ? Math.round((openedCount / books.length) * 100) : 0;

  return (
    <aside
      aria-label="Книжный адвент-календарь"
      className="collection-glass-card flex flex-col justify-between"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="collection-section-title">Книжный адвент-календарь</div>
          <h3 className="mt-1 text-lg font-semibold text-[#dfe2f1]">
            Открой все {books.length} окошек
          </h3>
        </div>
        <span className="shrink-0 text-sm text-white/50">
          Открыто <b className="text-[#f59e0b]">{openedCount}</b> из {books.length} 🎄
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {books.map((book, index) => {
          const open = !!book.slug && savedSlugs.has(book.slug);
          return (
            <button
              key={book.id}
              type="button"
              data-advent-window={book.slug ?? book.id}
              data-open={open ? "true" : "false"}
              aria-label={open ? `Открыто: ${book.title}` : `Окошко ${index + 1}`}
              onClick={() => onSelectBook(book)}
              className="aspect-[3/4] cursor-pointer outline-none [perspective:600px] focus-visible:ring-2 focus-visible:ring-[#f59e0b]"
            >
              <span
                className="relative block h-full w-full transition-transform duration-500 [transform-style:preserve-3d]"
                style={{ transform: open ? "rotateY(180deg)" : "rotateY(0deg)" }}
              >
                {/* Лицевая сторона — закрытое окошко с номером */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 grid place-items-center rounded-lg border border-white/10 text-lg font-semibold text-white/40 [backface-visibility:hidden]"
                  style={{
                    background:
                      "repeating-linear-gradient(135deg, #1c2439 0 8px, #1a2135 8px 16px)",
                    fontFamily: "'Newsreader', serif",
                  }}
                >
                  {index + 1}
                </span>
                {/* Обратная сторона — обложка открытой книги */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden rounded-lg border border-[#f59e0b]/70 [backface-visibility:hidden]"
                  style={{ transform: "rotateY(180deg)" }}
                >
                  {book.coverImageUrl && (
                    <img
                      src={proxyImageUrl(book.coverImageUrl, 200)}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[#f59e0b] transition-all duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-3 text-[13px] text-white/40">
        Добавляй книги на полку — и окошки будут открываться. Нажми на окошко, чтобы подсмотреть
        книгу.
      </p>
    </aside>
  );
}
