import {
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BookOpen } from "lucide-react";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import {
  chunkRows,
  colorFor,
  COVER_RATIO,
  layoutRow,
  pickBreakpoint,
  readableText,
  rowOffset,
  thicknessForBook,
} from "./bookcaseGeometry";

/** Боковые поля шкафа с рамкой, px (в прототипе --bc-pad задаётся inline) */
const FRAME_PAD = 26;

interface BookcaseShelfProps {
  books: Book[];
  /**
   * Книга из панели: открывается в своём ряду. Остальные ряды живут
   * независимо — у каждого своя открытая книга, она не закрывается,
   * когда открывают книгу в другом ряду.
   */
  openBookId?: string;
  onSelect: (book: Book, isAlreadyOpen: boolean) => void;
  onHover: () => void;
}

export function BookcaseShelf({ books, openBookId, onSelect, onHover }: BookcaseShelfProps) {
  const rackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const [openBookIds, setOpenBookIds] = useState<
    Record<string, { bookId: string; shelfBookIds: string[] }>
  >({});
  const [shelfWidth, setShelfWidth] = useState(() =>
    typeof window === "undefined" ? 768 : Math.max(1, window.innerWidth - 64),
  );

  useEffect(() => {
    const rack = rackRef.current;
    if (!rack) return;

    const updateWidth = () => {
      if (rack.clientWidth > 0) setShelfWidth(rack.clientWidth);
    };
    updateWidth();

    window.addEventListener("resize", updateWidth);
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateWidth);
    resizeObserver?.observe(rack);

    return () => {
      window.removeEventListener("resize", updateWidth);
      resizeObserver?.disconnect();
    };
  }, []);

  const breakpoint = pickBreakpoint(shelfWidth);
  const coverWidth = Math.round(breakpoint.height * COVER_RATIO);
  const rowWidth = Math.max(0, shelfWidth - FRAME_PAD * 2);

  const items = useMemo(
    () =>
      books.map((book) => ({
        book,
        thickness: thicknessForBook(String(book.id), book.pageCount),
      })),
    [books],
  );
  // Запас под открытую книгу: самая тонкая книга, развернувшись обложкой,
  // добавляет к ширине ряда (cover - толщина) + дополнительные зазоры вокруг.
  // Без запаса соседи открытой книги уезжают за края ряда и обрезаются рамой.
  const openReserve = useMemo(() => {
    if (items.length === 0) return 0;
    const minThickness = Math.min(...items.map((item) => item.thickness));
    return Math.max(0, coverWidth - minThickness + 26);
  }, [items, coverWidth]);
  const rows = useMemo(
    () =>
      chunkRows(
        items,
        Math.max(0, rowWidth - openReserve),
        breakpoint.perRow,
      ),
    [items, rowWidth, openReserve, breakpoint.perRow],
  );

  const selectBook = (
    book: Book,
    shelfId: string,
    shelfBookIds: string[],
    currentOpenBookId: string | undefined,
  ) => {
    const isAlreadyOpen = book.id === currentOpenBookId;
    onSelect(book, isAlreadyOpen);
    // Обратный клик по открытой книге складывает её к корешку ("")
    setOpenBookIds((current) => ({
      ...current,
      [shelfId]: { bookId: isAlreadyOpen ? "" : book.id, shelfBookIds },
    }));
  };

  const handleBookNavigation = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentBook: Book,
    shelfBooks: Book[],
    shelfId: string,
    shelfBookIds: string[],
    currentOpenBookId: string | undefined,
  ) => {
    const direction =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (direction === 0 || shelfBooks.length < 2) return;

    event.preventDefault();
    const currentIndex = shelfBooks.findIndex(
      (book) => book.id === currentBook.id,
    );
    const nextIndex =
      (currentIndex + direction + shelfBooks.length) % shelfBooks.length;
    const nextBook = shelfBooks[nextIndex];
    if (!nextBook) return;

    selectBook(nextBook, shelfId, shelfBookIds, currentOpenBookId);
    buttonRefs.current.get(nextBook.id)?.focus();
  };

  if (books.length === 0) {
    return (
      <div className="bookcase-empty">
        <BookOpen size={24} aria-hidden="true" />
        <p>На этой полке пока нет книг</p>
      </div>
    );
  }

  return (
    <div
      className="bc bc--framed"
      ref={rackRef}
      style={{ "--bc-pad": `${FRAME_PAD}px` } as CSSProperties}
    >
      <i className="bc-cap" aria-hidden="true" />
      {rows.map((row) => {
        const shelfId = row[0]?.book.id ?? "";
        const shelfBookIds = row.map((item) => item.book.id);
        const savedOpenBook = openBookIds[shelfId];
        const defaultOpenBookId =
          row.length > 1 ? (row[row.length - 1]?.book.id ?? "") : "";
        const addedToEnd =
          savedOpenBook &&
          shelfBookIds.length > savedOpenBook.shelfBookIds.length &&
          savedOpenBook.shelfBookIds.every(
            (bookId, index) => shelfBookIds[index] === bookId,
          );
        // Книга из панели открывается в своём ряду; другие ряды не трогаем
        const controlledInRow =
          openBookId && shelfBookIds.includes(openBookId)
            ? openBookId
            : undefined;
        const rowOpenBookId =
          controlledInRow ??
          (savedOpenBook && savedOpenBook.bookId === ""
            ? addedToEnd
              ? defaultOpenBookId
              : ""
            : savedOpenBook &&
                shelfBookIds.includes(savedOpenBook.bookId) &&
                !addedToEnd
              ? savedOpenBook.bookId
              : defaultOpenBookId);

        const thicknesses = row.map((item) => item.thickness);
        const openIndex = row.findIndex(
          (item) => item.book.id === rowOpenBookId,
        );
        const layout = layoutRow(thicknesses, openIndex, coverWidth);
        const offset = rowOffset(layout, rowWidth, openIndex, coverWidth);
        const shelfBooks = row.map((item) => item.book);

        return (
          <div key={shelfId}>
            <div
              className="bc-rw"
              style={
                {
                  "--bc-h": `${breakpoint.height}px`,
                  "--bc-cw": `${coverWidth}px`,
                } as CSSProperties
              }
            >
              <div className="bc-row">
                {row.map((item, index) => {
                  const book = item.book;
                  const isOpen = index === openIndex;
                  const color = colorFor(String(book.id));
                  const coverSrc = book.coverImageUrl
                    ? proxyImageUrl(book.coverImageUrl)
                    : "";
                  const pageDescription = book.pageCount
                    ? `${book.pageCount} страниц`
                    : "количество страниц не указано";
                  const left = offset + (layout.slots[index] ?? 0);

                  return (
                    <div
                      key={book.id}
                      className={`bc-book${isOpen ? " is-open" : ""}`}
                      style={
                        {
                          "--bc-t": `${item.thickness}px`,
                          "--bc-c": color,
                          "--bc-fg": readableText(color),
                          left: `${left}px`,
                        } as CSSProperties
                      }
                    >
                      <button
                        type="button"
                        ref={(element) => {
                          if (element) buttonRefs.current.set(book.id, element);
                          else buttonRefs.current.delete(book.id);
                        }}
                        className="bc-hit"
                        aria-label={`${book.title}${book.author ? `, ${book.author}` : ""}, ${pageDescription}`}
                        aria-pressed={isOpen}
                        aria-keyshortcuts="ArrowLeft ArrowRight"
                        onKeyDown={(event) =>
                          handleBookNavigation(
                            event,
                            book,
                            shelfBooks,
                            shelfId,
                            shelfBookIds,
                            rowOpenBookId || undefined,
                          )
                        }
                        onPointerEnter={(event) => {
                          if (event.pointerType === "mouse") onHover();
                        }}
                        onClick={() => {
                          selectBook(
                            book,
                            shelfId,
                            shelfBookIds,
                            rowOpenBookId || undefined,
                          );
                        }}
                      />
                      <div className="bc-pull" aria-hidden="true">
                        <div className="bc-turn">
                          <div className="bc-spine">
                            <b>{book.title}</b>
                            {book.author && <i>{book.author}</i>}
                          </div>
                          <div className="bc-cover">
                            {coverSrc ? (
                              <img
                                src={coverSrc}
                                alt=""
                                loading="lazy"
                                draggable={false}
                              />
                            ) : (
                              <div className="bc-cover-fb">
                                <span>{book.title}</span>
                                {book.author && <em>{book.author}</em>}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="bc-sh" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="bc-board" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
}
