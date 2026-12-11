// Карточка тропа с переворотом. Механика — как у NeonFlipCollectionCard
// (hover с задержкой, кнопка для тача/клавиатуры, перенос фокуса),
// визуал — токены TopicPage (brutal-card), без неона рейтингов.
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pointer } from "lucide-react";
import type { TopicBook } from "@/types/topic";
import type { TopicTrope } from "@/data/topic-content";
import { pluralize } from "@/lib/plural";
import { BookCover } from "./BookCover";
import { TOPIC_CARD_STYLE } from "../lib/cardSurface";

const FLIP_IN_DELAY = 140;
const FLIP_OUT_DELAY = 120;

interface TropeCardProps {
  trope: TopicTrope;
  /** уже сопоставленные книги тропа (matchTropeBooks) */
  books: TopicBook[];
  /** ссылка на страницу тропа (есть, когда книг ≥ 6 — порог страницы) */
  href?: string;
}

export const TropeCard = memo(function TropeCard({ trope, books, href }: TropeCardProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const wrapRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const enterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // hover-переворот только на устройствах с настоящим курсором (значение фиксируется при первом рендере)
  const canHoverRef = useRef(
    typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
  );

  const clearTimers = useCallback(() => {
    if (enterTimer.current) clearTimeout(enterTimer.current);
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    enterTimer.current = null;
    leaveTimer.current = null;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Фокус остался внутри скрывающейся стороны → на кнопку переворота
  useEffect(() => {
    const active = document.activeElement;
    const wrap = wrapRef.current;
    if (!active || !wrap || active === document.body || !wrap.contains(active)) return;
    const hiddenSide = wrap.querySelector(isFlipped ? '[data-side="front"]' : '[data-side="back"]');
    if (hiddenSide?.contains(active)) toggleRef.current?.focus();
  }, [isFlipped]);

  const handleMouseEnter = useCallback(() => {
    if (!canHoverRef.current) return;
    clearTimers();
    enterTimer.current = setTimeout(() => setIsFlipped(true), FLIP_IN_DELAY);
  }, [clearTimers]);

  const handleMouseLeave = useCallback(() => {
    if (!canHoverRef.current) return;
    clearTimers();
    leaveTimer.current = setTimeout(() => setIsFlipped(false), FLIP_OUT_DELAY);
  }, [clearTimers]);

  const Icon = trope.icon;
  const shown = books.slice(0, 4);
  const rest = books.length - shown.length;

  return (
    <article
      ref={wrapRef}
      className="relative h-52 perspective-distant cursor-pointer"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className={`absolute inset-0 transition-transform duration-500 transform-3d ${
          isFlipped ? "transform-[rotateX(180deg)]" : ""
        }`}
      >
        {/* Лицевая сторона */}
        <div
          data-side="front"
          aria-hidden={isFlipped || undefined}
          style={TOPIC_CARD_STYLE}
          className={`absolute inset-0 rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.45)] p-4 flex flex-col backface-hidden transform-[translateZ(0)] transition-colors hover:border-(--accent-main)/60 ${
            isFlipped ? "pointer-events-none" : ""
          }`}
        >
          <span className="inline-flex w-fit rounded-lg border border-white/10 bg-white/6 p-2">
            <Icon size={22} className="text-(--accent-main)" aria-hidden />
          </span>
          <h3 className="text-lg font-bold text-(--ink-0) mt-2 leading-snug">
            {href ? (
              <Link
                to={href}
                tabIndex={isFlipped ? -1 : undefined}
                className="hover:text-(--accent-main) transition-colors"
              >
                {trope.title}
              </Link>
            ) : (
              trope.title
            )}
          </h3>
          <p className="text-sm text-(--ink-2) mt-1">{trope.hint}</p>
          {books.length > 0 && (
            <p className="text-xs text-(--ink-2) mt-auto">
              {books.length} {pluralize(books.length, ["книга", "книги", "книг"])} на BookStrata
            </p>
          )}
        </div>

        {/* Оборот */}
        <div
          data-side="back"
          aria-hidden={!isFlipped || undefined}
          style={TOPIC_CARD_STYLE}
          className={`absolute inset-0 rounded-xl border shadow-[0_10px_36px_rgba(0,0,0,0.45)] p-4 flex flex-col backface-hidden transform-[rotateX(180deg)_translateZ(0)] ${
            !isFlipped ? "pointer-events-none" : ""
          }`}
        >
          <p className="text-sm text-(--ink-1) leading-relaxed pr-8">{trope.description}</p>
          {books.length > 0 ? (
            <div className="mt-auto flex items-end gap-2">
              {shown.map((book) => (
                <BookCover
                  key={book.id}
                  book={book}
                  width={160}
                  tabIndex={isFlipped ? 0 : -1}
                  className="w-11 h-16 rounded-sm shadow-sm"
                />
              ))}
              {rest > 0 && (
                <span className="text-xs font-mono text-(--ink-2) pb-1">+{rest}</span>
              )}
            </div>
          ) : (
            <p className="mt-auto text-sm text-(--ink-2)">Подбираем книги — загляните позже</p>
          )}
        </div>
      </div>

      <button
        ref={toggleRef}
        type="button"
        aria-pressed={isFlipped}
        aria-label={isFlipped ? `Скрыть книги: ${trope.title}` : `Показать книги: ${trope.title}`}
        onClick={() => {
          clearTimers();
          setIsFlipped((v) => !v);
        }}
        className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 backdrop-blur-sm text-white/80 hover:text-white hover:border-(--accent-main)/70 transition-colors"
        title={isFlipped ? "Скрыть книги" : "Показать книги"}
      >
        <Pointer size={16} aria-hidden />
      </button>
    </article>
  );
});
