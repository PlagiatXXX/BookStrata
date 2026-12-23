import {
  type CSSProperties,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BookOpen } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DraggableSyntheticListeners,
} from "@dnd-kit/core";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import {
  chunkRows,
  colorFor,
  COVER_RATIO,
  layoutRow,
  moveBook,
  pickBreakpoint,
  readableText,
  reflowRows,
  rowOffset,
  thicknessForBook,
} from "./bookcaseGeometry";

/** Боковые поля шкафа с рамкой, px (в прототипе --bc-pad задаётся inline) */
const FRAME_PAD = 26;

/**
 * Какая книга раскрыта в ряду: controlled-книга из панели или первая
 * книга ряда из набора открытых. Нет — ряд закрыт.
 */
function resolveRowOpenBookId(
  shelfBookIds: string[],
  controlledOpenBookId: string | undefined,
  openBookIds: string[],
): string {
  if (controlledOpenBookId && shelfBookIds.includes(controlledOpenBookId)) {
    return controlledOpenBookId;
  }
  return shelfBookIds.find((bookId) => openBookIds.includes(bookId)) ?? "";
}

/** Id раскрытых книг по текущему раскладу — фиксируем их на время драга,
 *  чтобы раскладка не менялась и книга не «открывалась» под курсором. */
function computeOpenBookIds(
  books: Book[],
  rowWidth: number,
  controlledOpenBookId: string | undefined,
  openBookIds: string[],
): string[] {
  const items = books.map((book) => ({
    book,
    thickness: thicknessForBook(String(book.id), book.pageCount),
    rowStart: Boolean(book.rowStart),
  }));
  const rows = chunkRows(items, Math.max(0, rowWidth));
  const openIds: string[] = [];
  for (const row of rows) {
    const shelfBookIds = row.map((item) => item.book.id);
    const id = resolveRowOpenBookId(
      shelfBookIds,
      controlledOpenBookId,
      openBookIds,
    );
    if (id) openIds.push(id);
  }
  return openIds;
}

interface BookcaseShelfProps {
  books: Book[];
  /**
   * Книга из панели: открывается в своём ряду. Остальные ряды живут
   * независимо — у каждого своя открытая книга, она не закрывается,
   * когда открывают книгу в другом ряду.
   */
  openBookId?: string;
  /** Открытые книги по рядам (не больше одной на ряд); пусто — все закрыты */
  openBookIds?: string[];
  onOpenBookIdsChange?: (bookIds: string[]) => void;
  onSelect: (book: Book, isAlreadyOpen: boolean) => void;
  onHover: () => void;
  /**
   * Не задан — полка статична (публичная). Задан — книги перетаскиваются
   * (drag-and-drop), сюда приходит новый порядок видимых книг.
   */
  onReorder?: (books: Book[]) => void;
}

interface BookViewProps {
  book: Book;
  thickness: number;
  isOpen: boolean;
  left: number;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onSelectBook: () => void;
  onNavigate: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onPointerEnter: (event: React.PointerEvent<HTMLButtonElement>) => void;
  /** Только в drag-варианте: ref узла + слушатели на кнопке */
  nodeRef?: (element: HTMLDivElement | null) => void;
  /** Droppable на кнопке: раскрытая книга занимает ширину обложки (весь слот) */
  dropRef?: (element: HTMLButtonElement | null) => void;
  dragListeners?: DraggableSyntheticListeners;
  isDragging?: boolean;
  isOver?: boolean;
  /** Книга только что встала на новое место после перетаскивания — подсветка */
  isJustMoved?: boolean;
  /** Соседи по ряду подпрыгивают вместе с приземлившейся книгой */
  isBouncing?: boolean;
}

function BookCaseBookView({
  book,
  thickness,
  isOpen,
  left,
  buttonRef,
  onSelectBook,
  onNavigate,
  onPointerEnter,
  nodeRef,
  dropRef,
  dragListeners,
  isDragging,
  isOver,
  isJustMoved,
  isBouncing,
}: BookViewProps) {
  const color = colorFor(String(book.id));
  const coverSrc = book.coverImageUrl ? proxyImageUrl(book.coverImageUrl) : "";
  const pageDescription = book.pageCount
    ? `${book.pageCount} страниц`
    : "количество страниц не указано";

  return (
    <div
      ref={nodeRef}
      className={`bc-book${isOpen ? " is-open" : ""}${isDragging ? " bc-book--dragging" : ""}${isOver && !isDragging ? " bc-book--over" : ""}${isJustMoved ? " bc-book--just-moved" : ""}${isBouncing ? " bc-book--bounce" : ""}`}
      style={
        {
          "--bc-t": `${thickness}px`,
          "--bc-c": color,
          "--bc-fg": readableText(color),
          left: `${left}px`,
        } as CSSProperties
      }
    >
      <button
        type="button"
        ref={(element) => {
          buttonRef(element);
          dropRef?.(element);
        }}
        className="bc-hit"
        aria-label={`${book.title}${book.author ? `, ${book.author}` : ""}, ${pageDescription}`}
        aria-pressed={isOpen}
        aria-keyshortcuts="ArrowLeft ArrowRight"
        onKeyDown={onNavigate}
        onPointerEnter={onPointerEnter}
        onClick={onSelectBook}
        {...dragListeners}
      />
      <div className="bc-pull" aria-hidden="true">
        <div className="bc-turn">
          <div className="bc-spine">
            <b>{book.title}</b>
            {book.author && <i>{book.author}</i>}
          </div>
          <div className="bc-cover">
            {coverSrc ? (
              <img src={coverSrc} alt="" loading="lazy" draggable={false} />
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
}

/**
 * Книга с перетаскиванием: draggable+droppable на одном узле, слушатели —
 * на кнопке клика. Live-превью перестановки даёт не sortable-FLIP (он
 * конфликтует с ручной геометрией left: прыжок при drop), а preview-порядок
 * в стейте родителя — позиции всегда считаются одним способом.
 */
function DraggableBookCaseBook(props: BookViewProps) {
  const {
    setNodeRef: setDragRef,
    listeners,
    isDragging,
  } = useDraggable({ id: props.book.id });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: props.book.id });
  return (
    <BookCaseBookView
      {...props}
      nodeRef={setDragRef}
      dropRef={setDropRef}
      dragListeners={listeners}
      isDragging={isDragging}
      isOver={isOver}
    />
  );
}

/** Droppable-зона «после последней книги»: без неё курсор за последней
 *  книгой не попадает ни в один droppable — книга «отскакивает» назад. */
const SHELF_END_ID = "__shelf_end__";

function ShelfEndSlot({ left, width }: { left: number; width: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: SHELF_END_ID });
  return (
    <div
      ref={setNodeRef}
      aria-hidden="true"
      className={`bc-end-slot${isOver ? " bc-book--over" : ""}`}
      style={{ left: `${left}px`, width: `${width}px` }}
    />
  );
}

const EMPTY_OPEN_BOOK_IDS: string[] = [];

export function BookcaseShelf({
  books,
  openBookId,
  openBookIds = EMPTY_OPEN_BOOK_IDS,
  onOpenBookIdsChange,
  onSelect,
  onHover,
  onReorder,
}: BookcaseShelfProps) {
  const rackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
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

  // Drag-and-drop как в редакторе тир-листов: мышь — движение от 8px,
  // тач — удержание 120 мс (иначе конфликтует со скроллом и тапом по книге).
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 12 },
    }),
  );
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  // Книга, только что вставшая на новое место: подсвечивается ~1.1 c,
  // иначе после drop взгляд не успевает найти её среди корешков.
  const [justMovedBookId, setJustMovedBookId] = useState<string | null>(null);
  const justMovedTimerRef = useRef<number | undefined>(undefined);
  const previewBaseRef = useRef<Book[] | null>(null);
  const previewCommittedRef = useRef(false);
  const previewTimerRef = useRef<number | undefined>(undefined);
  // Наклон книги в руке: живёт в CSS-переменной overlay, без ререндеров
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragTiltTimerRef = useRef<number | undefined>(undefined);
  const lastDragXRef = useRef(0);
  // FLIP для переноса между рядами: позиция книги до drop → анимация полёта
  const flipRef = useRef<{ bookId: string; rect: DOMRect } | null>(null);
  const pendingFlipLandingRef = useRef(false);

  useEffect(
    () => () => {
      window.clearTimeout(justMovedTimerRef.current);
      window.clearTimeout(dragTiltTimerRef.current);
    },
    [],
  );

  const markJustMoved = useCallback((bookId: string) => {
    setJustMovedBookId(bookId);
    window.clearTimeout(justMovedTimerRef.current);
    justMovedTimerRef.current = window.setTimeout(
      () => setJustMovedBookId(null),
      1150,
    );
  }, []);

  // Live-превью порядка во время драга: на dragover переупорядочиваем копию
  // списка — chunkRows/layout пересчитываются, соседи плавно (transition
  // left) разъезжаются в реальном времени. На drop preview совпадает с
  // финальным порядком, поэтому прыжка в месте, где книгу взяли, нет.
  const [previewBooks, setPreviewBooks] = useState<Book[] | null>(null);
  // Раскрытые книги, зафиксированные на время драга: layout не меняется
  // (сворачивание/раскрытие сдвигало геометрию и уводило drop-цель).
  const [dragOpenBookIds, setDragOpenBookIds] = useState<string[] | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveBookId(String(event.active.id));
    lastDragXRef.current = 0;
    window.clearTimeout(dragTiltTimerRef.current);
    overlayRef.current?.style.setProperty("--bc-tilt", "0deg");
    setDragOpenBookIds(
      computeOpenBookIds(
        books,
        Math.max(0, shelfWidth - FRAME_PAD * 2),
        openBookId,
        openBookIds,
      ),
    );
    previewBaseRef.current = books;
    previewCommittedRef.current = false;
    window.clearTimeout(previewTimerRef.current);
    setPreviewBooks(books);
  };

  // Книга в руке наклоняется в сторону движения и выпрямляется, если её
  // остановили: наклон пишем прямо в CSS-переменную overlay без ререндеров.
  const handleDragMove = (event: DragMoveEvent) => {
    const dx = event.delta.x;
    const velocity = dx - lastDragXRef.current;
    lastDragXRef.current = dx;
    const tilt = Math.max(-6, Math.min(6, velocity * 0.5));
    overlayRef.current?.style.setProperty("--bc-tilt", `${tilt}deg`);
    window.clearTimeout(dragTiltTimerRef.current);
    dragTiltTimerRef.current = window.setTimeout(() => {
      overlayRef.current?.style.setProperty("--bc-tilt", "0deg");
    }, 120);
  };

  const breakpoint = pickBreakpoint(shelfWidth);
  const coverWidth = Math.round(breakpoint.height * COVER_RATIO);
  const rowWidth = Math.max(0, shelfWidth - FRAME_PAD * 2);

  // Ряды шкафа — явные «полки»: chunkRows учитывает rowStart у книг.
  // При переносе между рядами ряд-источник остаётся короче на одну книгу
  // (никакого «обмена» с соседним рядом): при фиксации перестановки первая
  // книга каждого ряда помечается rowStart и уходит на сервер.
  const bookRowsOf = (list: Book[]): Book[][] => {
    const bookItems = list.map((book) => ({
      book,
      thickness: thicknessForBook(String(book.id), book.pageCount),
      rowStart: Boolean(book.rowStart),
    }));
    return chunkRows(bookItems, Math.max(0, rowWidth)).map((row) =>
      row.map((item) => item.book),
    );
  };

  const flattenBookRows = (bookRows: Book[][]): Book[] =>
    bookRows.flatMap((row) =>
      row.map((book, index) => ({ ...book, rowStart: index === 0 })),
    );

  // Переполнение ряда после переноса: хвост уезжает в начало следующего ряда
  // (или в новый ряд в конце), порядок книг в плоском списке не меняется.
  const reflow = (bookRows: Book[][]): Book[][] =>
    reflowRows(
      bookRows.filter((row) => row.length > 0),
      rowWidth,
      (book) => thicknessForBook(String(book.id), book.pageCount),
    );

  const handleDragOver = (event: DragOverEvent) => {
    if (!event.over) return;
    const activeId = String(event.active.id);
    const overId = String(event.over.id);
    setPreviewBooks((prev) => {
      const base = prev ?? books;
      const rowsCur = bookRowsOf(base);
      const activeRowIdx = rowsCur.findIndex((row) =>
        row.some((book) => book.id === activeId),
      );
      if (activeRowIdx < 0) return prev;
      let nextRows: Book[][];
      if (overId === SHELF_END_ID) {
        // Конец последнего ряда — превью только если активная уже в нём
        if (activeRowIdx !== rowsCur.length - 1) return prev;
        const row = rowsCur[activeRowIdx]!;
        const last = row[row.length - 1];
        if (!last || last.id === activeId) return prev;
        nextRows = rowsCur.map((r, index) =>
          index === activeRowIdx ? moveBook(r, activeId, last.id, true) : r,
        );
      } else {
        const overRowIdx = rowsCur.findIndex((row) =>
          row.some((book) => book.id === overId),
        );
        // Между рядами live-превью не двигаем — перенос фиксируется на drop
        if (overRowIdx !== activeRowIdx) return prev;
        nextRows = rowsCur.map((r, index) =>
          index === activeRowIdx ? moveBook(r, activeId, overId) : r,
        );
      }
      const next = flattenBookRows(nextRows);
      return next.some((book, index) => book.id !== base[index]?.id)
        ? next
        : prev;
    });
  };

  // Preview после drop не сбрасываем synchronно: optimistic-обновление
  // родителя асинхронно, и на один кадр UI показал бы старый порядок
  // (книги «прокатывались назад»). Держим preview до совпадения с новым
  // порядком пропсов — сброс в эффекте ниже бесшовен. Таймер — страховка
  // на случай ошибки мутации (откат кэша родителем).
  useEffect(() => {
    if (!previewBooks || !previewCommittedRef.current) return;
    const sameAsPreview =
      books.length === previewBooks.length &&
      books.every((book, index) => book.id === previewBooks[index]?.id);
    const base = previewBaseRef.current;
    const booksChanged =
      !base ||
      books.length !== base.length ||
      books.some((book, index) => book.id !== base[index]?.id);
    if (sameAsPreview || booksChanged) {
      previewCommittedRef.current = false;
      window.clearTimeout(previewTimerRef.current);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- бесшовный сброс preview при совпадении с серверным порядком
      setPreviewBooks(null);
    }
  }, [books, previewBooks]);

  useEffect(
    () => () => window.clearTimeout(previewTimerRef.current),
    [],
  );

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveBookId(null);
    setDragOpenBookIds(null);
    window.clearTimeout(dragTiltTimerRef.current);
    overlayRef.current?.style.setProperty("--bc-tilt", "0deg");
    lastDragXRef.current = 0;
    const finalPreview = previewBooks;
    if (!onReorder) {
      setPreviewBooks(null);
      return;
    }
    const resetPreview = () => {
      previewCommittedRef.current = false;
      window.clearTimeout(previewTimerRef.current);
      setPreviewBooks(null);
    };
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId) {
      resetPreview();
      return;
    }
    const base = finalPreview ?? books;
    const rowsCur = bookRowsOf(base);
    const activeRowIdx = rowsCur.findIndex((row) =>
      row.some((book) => book.id === activeId),
    );
    if (activeRowIdx < 0) {
      resetPreview();
      return;
    }
    let next: Book[] | null = null;
    let rowChanged = false;

    if (overId === SHELF_END_ID) {
      // Конец последнего ряда: активная переезжает в конец последнего ряда
      const rowsCopy = rowsCur.map((row) => [...row]);
      const activeIdx = rowsCopy[activeRowIdx]!.findIndex(
        (book) => book.id === activeId,
      );
      const [moved] = rowsCopy[activeRowIdx]!.splice(activeIdx, 1);
      if (moved) {
        rowChanged = activeRowIdx !== rowsCopy.length - 1;
        rowsCopy[rowsCopy.length - 1]!.push(moved);
        next = flattenBookRows(reflow(rowsCopy));
      }
    } else {
      const overRowIdx = rowsCur.findIndex((row) =>
        row.some((book) => book.id === overId),
      );
      if (overRowIdx < 0) {
        resetPreview();
        return;
      }
      if (overRowIdx !== activeRowIdx) {
        // Между рядами: активная книга переезжает в целевой ряд на позицию
        // drop-цели (до/после — по X курсора). Ряд-источник остаётся на одну
        // книгу короче — книги из соседнего ряда не «подтягиваются» вверх.
        const overRect = event.over?.rect;
        const activator = event.activatorEvent as
          | (Event & { clientX?: number })
          | undefined;
        const pointerX =
          typeof activator?.clientX === "number"
            ? activator.clientX + event.delta.x
            : undefined;
        const translated = event.active.rect.current.translated;
        let after = false;
        if (overRect) {
          if (pointerX != null) {
            after = pointerX > overRect.left + overRect.width / 2;
          } else if (translated) {
            after =
              translated.left + translated.width / 2 >
              overRect.left + overRect.width / 2;
          }
        }
        const rowsCopy = rowsCur.map((row) => [...row]);
        const activeIdx = rowsCopy[activeRowIdx]!.findIndex(
          (book) => book.id === activeId,
        );
        const [moved] = rowsCopy[activeRowIdx]!.splice(activeIdx, 1);
        if (moved) {
          const targetRowIdx = rowsCopy.findIndex((row) =>
            row.some((book) => book.id === overId),
          );
          if (targetRowIdx >= 0) {
            const targetRow = rowsCopy[targetRowIdx]!;
            const overIdx = targetRow.findIndex((book) => book.id === overId);
            targetRow.splice(after ? overIdx + 1 : overIdx, 0, moved);
            rowChanged = true;
            next = flattenBookRows(reflow(rowsCopy));
          }
        }
      } else if (finalPreview) {
        // Внутри ряда preview уже показал финальный порядок — пересобираем
        // флаги разрывов рядов (первая книга ряда — rowStart).
        next = flattenBookRows(rowsCur);
      }
    }

    if (!next) {
      resetPreview();
      return;
    }
    const changed =
      next.length !== books.length ||
      next.some(
        (book, index) =>
          book.id !== books[index]?.id ||
          Boolean(book.rowStart) !== Boolean(books[index]?.rowStart),
      );
    if (!changed) {
      resetPreview();
      return;
    }
    previewCommittedRef.current = true;
    window.clearTimeout(previewTimerRef.current);
    previewTimerRef.current = window.setTimeout(() => {
      previewCommittedRef.current = false;
      setPreviewBooks(null);
    }, 2000);
    // Preview применяем сразу при drop: DOM-узел книги переезжает на новое
    // место до dropAnimation, и DragOverlay летит к цели, а не к старому
    // месту в исходном ряду (иначе корешок «пропадает» с полки).
    if (rowChanged) {
      const bookEl = buttonRefs.current
        .get(activeId)
        ?.closest<HTMLElement>(".bc-book");
      const rect =
        bookEl && typeof bookEl.getBoundingClientRect === "function"
          ? bookEl.getBoundingClientRect()
          : null;
      if (rect) {
        // Полёт между рядами: книга прилетает из старой точки, а подскок
        // и волна соседей запускаются после приземления.
        flipRef.current = { bookId: activeId, rect };
        pendingFlipLandingRef.current = true;
      }
    }
    setPreviewBooks(next);
    onReorder(next);
    if (!pendingFlipLandingRef.current) {
      markJustMoved(activeId);
    }
  };

  const handleDragCancel = () => {
    setActiveBookId(null);
    setDragOpenBookIds(null);
    window.clearTimeout(dragTiltTimerRef.current);
    overlayRef.current?.style.setProperty("--bc-tilt", "0deg");
    lastDragXRef.current = 0;
    previewCommittedRef.current = false;
    window.clearTimeout(previewTimerRef.current);
    setPreviewBooks(null);
  };

  const displayBooks = previewBooks ?? books;

  const items = useMemo(
    () =>
      displayBooks.map((book) => ({
        book,
        thickness: thicknessForBook(String(book.id), book.pageCount),
        rowStart: Boolean(book.rowStart),
      })),
    [displayBooks],
  );
  // Ряд заполняется на полную ширину. Запас под открытие не держим:
  // на мобильной ширине он съедал больше половины ряда (2–3 книги вместо 5).
  // Переполнение при открытии разруливает rowOffset — сдвигает ряд
  // и центрирует открытую книгу в видимой зоне.
  const rows = useMemo(
    () => chunkRows(items, Math.max(0, rowWidth)),
    [items, rowWidth],
  );

  // Controlled-книга (добавлена поиском или сменила статус) открывается в
  // своём ряду и запоминается в наборе: прежняя открытая этого ряда
  // закрывается, остальные ряды не трогаем. Если openBookId уже в наборе —
  // это результат клика по полке, состояние уже актуально.
  useEffect(() => {
    if (!openBookId || openBookIds.includes(openBookId)) return;
    const row = rows.find((itemRow) =>
      itemRow.some((item) => item.book.id === openBookId),
    );
    if (!row) return;
    const rowIds = row.map((item) => item.book.id);
    onOpenBookIdsChange?.([
      ...openBookIds.filter((id) => !rowIds.includes(id)),
      openBookId,
    ]);
  }, [openBookId, openBookIds, onOpenBookIdsChange, rows]);

  // FLIP при переносе книги в другой ряд: DOM-узел перемонтирован в новом
  // ряду, поэтому запускаем WAAPI от старой позиции к новой по дуге.
  // Подсветка и волна соседей — после приземления.
  useLayoutEffect(() => {
    const flip = flipRef.current;
    if (!flip) return;
    flipRef.current = null;
    const land = () => markJustMoved(flip.bookId);
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = buttonRefs.current
      .get(flip.bookId)
      ?.closest<HTMLElement>(".bc-book");
    if (
      !el ||
      reduceMotion ||
      typeof el.getBoundingClientRect !== "function" ||
      typeof el.animate !== "function"
    ) {
      land();
      return;
    }
    const to = el.getBoundingClientRect();
    const dx = flip.rect.left - to.left;
    const dy = flip.rect.top - to.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
      land();
      return;
    }
    const tilt = Math.max(-6, Math.min(6, dx * 0.02));
    const midDx = dx * 0.55;
    const midDy = dy * 0.55 - 18;
    el.style.zIndex = "4";
    let landed = false;
    const finish = () => {
      if (landed) return;
      landed = true;
      el.style.zIndex = "";
      land();
    };
    try {
      const animation = el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg)` },
          {
            transform: `translate(${midDx}px, ${midDy}px) rotate(${tilt / 2}deg)`,
            offset: 0.55,
          },
          { transform: "translate(0, 0) rotate(0deg)" },
        ],
        { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
      animation.addEventListener?.("finish", finish);
      animation.addEventListener?.("cancel", finish);
    } catch {
      finish();
    }
  }, [displayBooks, markJustMoved]);

  const setOpenBookIds = (next: string[]) => {
    if (
      next.length === openBookIds.length &&
      next.every((id, index) => id === openBookIds[index])
    ) {
      return;
    }
    onOpenBookIdsChange?.(next);
  };

  const selectBook = (
    book: Book,
    shelfBookIds: string[],
    currentOpenBookId: string | undefined,
  ) => {
    const isAlreadyOpen = book.id === currentOpenBookId;
    onSelect(book, isAlreadyOpen);
    // В ряду всегда не больше одной открытой книги: обратный клик
    // складывает её к корешку, клик по другой — заменяет открытую.
    const next = openBookIds.filter((id) => !shelfBookIds.includes(id));
    if (!isAlreadyOpen) next.push(book.id);
    setOpenBookIds(next);
  };

  const handleBookNavigation = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentBook: Book,
    shelfBooks: Book[],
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

    selectBook(nextBook, shelfBookIds, currentOpenBookId);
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

  const rack = (
    <div
      className={`bc bc--framed${activeBookId ? " bc--dragging" : ""}`}
      ref={rackRef}
      style={{ "--bc-pad": `${FRAME_PAD}px` } as CSSProperties}
    >
      <i className="bc-cap" aria-hidden="true" />
      {rows.map((row, rowIndex) => {
        const shelfBookIds = row.map((item) => item.book.id);
        // Книга из панели открывается в своём ряду; другие ряды не трогаем
        const rowOpenBookId = resolveRowOpenBookId(
          shelfBookIds,
          openBookId,
          openBookIds,
        );
        const movedIndexInRow = justMovedBookId
          ? row.findIndex((item) => item.book.id === justMovedBookId)
          : -1;

        const thicknesses = row.map((item) => item.thickness);
        // Во время драга открытые книги заморожены по id — раскладка не
        // меняется, и книга не «раскрывается» при перестановке соседей.
        const openIndex = dragOpenBookIds
          ? row.findIndex((item) => dragOpenBookIds.includes(item.book.id))
          : row.findIndex((item) => item.book.id === rowOpenBookId);
        const effectiveOpenBookId =
          openIndex >= 0 ? (row[openIndex]?.book.id ?? "") : "";
        const layout = layoutRow(thicknesses, openIndex, coverWidth);
        const offset = rowOffset(layout, rowWidth, openIndex, coverWidth);
        const shelfBooks = row.map((item) => item.book);

        return (
          <div key={`row-${rowIndex}`}>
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
                  const viewProps: BookViewProps = {
                    book,
                    thickness: item.thickness,
                    isOpen: index === openIndex,
                    isJustMoved: book.id === justMovedBookId,
                    isBouncing:
                      movedIndexInRow >= 0 && book.id !== justMovedBookId,
                    left: offset + (layout.slots[index] ?? 0),
                    buttonRef: (element) => {
                      if (element) buttonRefs.current.set(book.id, element);
                      else buttonRefs.current.delete(book.id);
                    },
                    onSelectBook: () =>
                      selectBook(
                        book,
                        shelfBookIds,
                        effectiveOpenBookId || undefined,
                      ),
                    onNavigate: (event) =>
                      handleBookNavigation(
                        event,
                        book,
                        shelfBooks,
                        shelfBookIds,
                        effectiveOpenBookId || undefined,
                      ),
                    onPointerEnter: (event) => {
                      if (event.pointerType === "mouse") onHover();
                    },
                  };
                  return onReorder ? (
                    <DraggableBookCaseBook key={book.id} {...viewProps} />
                  ) : (
                    <BookCaseBookView key={book.id} {...viewProps} />
                  );
                })}
                {onReorder &&
                  rowIndex === rows.length - 1 &&
                  rowWidth - (offset + layout.width) > 8 && (
                    <ShelfEndSlot
                      left={offset + layout.width}
                      width={rowWidth - (offset + layout.width)}
                    />
                  )}
              </div>
            </div>
            <div className="bc-board" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );

  if (!onReorder) return rack;

  // Коллизии по точке курсора (а не по прямоугольнику перетаскиваемой книги):
  // при ручной геометрии корешков центр/размер активного узла смещены —
  // pointerWithin точно определяет книгу под курсором. Если курсор в шкафу,
  // но не на книге (зазор между рядами), берём ближайшую книгу.
  const collisionDetection: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    const point = args.pointerCoordinates;
    const rack = rackRef.current?.getBoundingClientRect();
    if (
      point &&
      rack &&
      point.x >= rack.left &&
      point.x <= rack.right &&
      point.y >= rack.top &&
      point.y <= rack.bottom
    ) {
      return closestCenter(args);
    }
    return [];
  };

  const activeBook = books.find((book) => book.id === activeBookId);
  const activeItem = items.find((item) => item.book.id === activeBookId);
  const activeColor = activeBook ? colorFor(String(activeBook.id)) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
        {rack}
      <DragOverlay
        dropAnimation={{ duration: 350, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      >
        {activeBook && activeItem && activeColor ? (
          <div
            ref={overlayRef}
            className="bc-book bc-book--overlay"
            style={
              {
                "--bc-t": `${activeItem.thickness}px`,
                "--bc-c": activeColor,
                "--bc-fg": readableText(activeColor),
                "--bc-h": `${breakpoint.height}px`,
                "--bc-cw": `${coverWidth}px`,
              } as CSSProperties
            }
          >
            <div className="bc-pull" aria-hidden="true">
              <div className="bc-turn">
                <div className="bc-spine">
                  <b>{activeBook.title}</b>
                  {activeBook.author && <i>{activeBook.author}</i>}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
