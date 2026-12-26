// src/pages/BookPage/BookTocMobile.tsx
// Оглавление на смартфоне: плавающая кнопка «Содержание» (появляется после
// героя) и панель снизу. Закрытие — крестик, фон, Escape и свайп вниз.
// Фокус заперт в панели, после закрытия возвращается на кнопку.
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import type { TocItem } from "./toc/buildTocItems";
import { formatTocCount, scrollToSection } from "./toc/tocUtils";

interface BookTocMobileProps {
  items: TocItem[];
  activeId: string | null;
  onSelect?: (id: string) => void;
}

/** С какой прокрутки показываем кнопку (герой уже пролистан) */
const SHOW_AFTER_PX = 480;
/** Порог свайпа вниз для закрытия панели */
const SWIPE_CLOSE_PX = 80;
const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function BookTocMobile({
  items,
  activeId,
  onSelect,
}: BookTocMobileProps) {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const [dragY, setDragY] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);

  // Кнопка появляется после прокрутки героя
  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > SHOW_AFTER_PX);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setDragY(0);
    buttonRef.current?.focus();
  }, []);

  // Escape, блокировка скролла страницы и фокус внутри панели
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const firstFocusable = panel?.querySelector<HTMLElement>(FOCUSABLE);
    firstFocusable?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, close]);

  if (items.length === 0) return null;

  const handleNavigate = (
    event: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    event.preventDefault();
    onSelect?.(id);
    close();
    // Прокрутка после закрытия панели, иначе фокус вернёт страницу наверх
    window.setTimeout(() => scrollToSection(id), 0);
  };

  return (
    <div className="xl:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        style={{ bottom: "9.5rem" }}
        className={`fixed right-4 z-40 inline-flex items-center gap-2 rounded-full border border-(--bp-outline-variant)/70 bg-(--bp-surface-container-high)/95 px-4 py-2.5 bp-font-label text-[13px] font-bold text-(--bp-on-surface) shadow-lg backdrop-blur-md transition-all duration-200 ${
          visible && !open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-2 opacity-0"
        }`}
      >
        <Icon
          name="format_list_bulleted"
          className="text-[18px] text-(--bp-primary)"
        />
        Содержание
      </button>

      {open && (
        <div className="fixed inset-0 z-60 xl:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            aria-hidden="true"
            onClick={close}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Содержание страницы книги"
            style={{ transform: `translateY(${Math.max(dragY, 0)}px)` }}
            className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[24px] border-t border-(--bp-outline-variant) bg-(--bp-surface-container-high) p-4 pb-8 shadow-2xl transition-transform duration-150"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1.5 w-12 cursor-grab rounded-full bg-(--bp-outline-variant)"
              onPointerDown={(event) => {
                startYRef.current = event.clientY;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (startYRef.current === null) return;
                setDragY(Math.max(event.clientY - startYRef.current, 0));
              }}
              onPointerUp={() => {
                if (dragY > SWIPE_CLOSE_PX) close();
                startYRef.current = null;
                setDragY(0);
              }}
              onPointerCancel={() => {
                startYRef.current = null;
                setDragY(0);
              }}
            />
            <div className="mb-2 flex items-center justify-between">
              <p className="bp-font-label text-[12px] font-bold uppercase tracking-[0.06em] text-(--bp-on-surface-variant)">
                Содержание
              </p>
              <button
                type="button"
                aria-label="Закрыть содержание"
                onClick={close}
                className="rounded-full p-1.5 text-(--bp-on-surface-variant) hover:bg-(--bp-surface-container) hover:text-(--bp-on-surface)"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>
            <nav
              aria-label="Содержание страницы книги"
              className="flex flex-col"
            >
              {items.map((item) => {
                const active = item.id === activeId;
                const count = formatTocCount(item);
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    aria-current={active ? "true" : undefined}
                    onClick={(event) => handleNavigate(event, item.id)}
                    className={`flex items-baseline justify-between gap-2 rounded-[12px] px-3 py-2.5 text-[15px] leading-5 transition-colors ${
                      active
                        ? "bg-(--bp-surface-container) font-semibold text-(--bp-primary)"
                        : "text-(--bp-on-surface) hover:bg-(--bp-surface-container)"
                    }`}
                  >
                    <span>{item.label}</span>
                    {count && (
                      <span className="bp-font-mono text-[12px] tabular-nums text-(--bp-on-surface-variant)">
                        {count}
                      </span>
                    )}
                  </a>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
