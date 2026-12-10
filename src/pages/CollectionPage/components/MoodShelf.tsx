import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import {
  MOOD_LABELS,
  MOOD_ORDER,
  STRAZH_CHIPS,
  matchesMood,
  type ChristmasMoodFilter,
  type StrazhChip,
} from "../christmasMoods";

export interface MoodShelfProps {
  /** Книги полки в порядке подборки (тиры сверху вниз) */
  books: Book[];
  mood: ChristmasMoodFilter;
  onMoodChange: (mood: ChristmasMoodFilter) => void;
  /** slug'и отмеченных на полке книг пользователя */
  savedSlugs: ReadonlySet<string>;
  onSelectBook: (book: Book) => void;
  onAskStrazh: (chip: StrazhChip) => void;
}

const GARLAND_COLORS = ["#f59e0b", "#e0574f", "#4fae7a", "#f6e3b0"];

/** Лампочки гирлянды вдоль провисшей дуги (как в прототипе): y — парабола на сегмент 125px */
const GARLAND_BULBS = Array.from({ length: 32 }, (_, i) => {
  const x = (i * 1000) / 31;
  const t = (x % 125) / 125;
  const y = 6 + 20 * 4 * t * (1 - t) + 3;
  return { x, y, color: GARLAND_COLORS[i % GARLAND_COLORS.length], delay: (i * 0.37) % 3 };
});

const GARLAND_PATH =
  "M0 6 Q 62 26 125 6 T 250 6 T 375 6 T 500 6 T 625 6 T 750 6 T 875 6 T 1000 6";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatRating(rating: number): string {
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(1).replace(".", ",");
}

/**
 * «Полка» рождественской подборки: все книги одним рядом с номерами,
 * фильтры по настроению затемняют неподходящие книги (не удаляют их).
 */
export function MoodShelf({
  books,
  mood,
  onMoodChange,
  savedSlugs,
  onSelectBook,
  onAskStrazh,
}: MoodShelfProps) {
  const chipClass = (active: boolean) =>
    `cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] ${
      active
        ? "border-[#f59e0b] bg-[#f59e0b] font-semibold text-[#1b1404]"
        : "border-white/15 bg-white/[0.04] text-white/60 hover:border-white/40 hover:text-white"
    }`;

  return (
    <section aria-label="Полка подборки" className="mb-8">
      {/* Фильтры по настроению */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onMoodChange("all")}
          aria-pressed={mood === "all"}
          className={chipClass(mood === "all")}
        >
          Все
        </button>
        {MOOD_ORDER.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onMoodChange(key)}
            aria-pressed={mood === key}
            className={chipClass(mood === key)}
          >
            {MOOD_LABELS[key]}
          </button>
        ))}
      </div>

      {/* Книги одним рядом на полке */}
      <div className="relative mt-10">
        {/* Гирлянда с лампочками над полкой */}
        <svg
          data-testid="mood-garland"
          aria-hidden="true"
          className="pointer-events-none absolute -top-5 left-0 right-0 h-6 w-full"
          preserveAspectRatio="none"
          viewBox="0 0 1000 30"
        >
          <path d={GARLAND_PATH} fill="none" stroke="#3a3324" strokeWidth="1" />
          {GARLAND_BULBS.map((bulb, i) => (
            <circle
              key={i}
              cx={bulb.x}
              cy={bulb.y}
              r="2.6"
              fill={bulb.color}
              className="mood-garland-bulb"
              style={{
                animationDelay: `${bulb.delay}s`,
                filter: `drop-shadow(0 0 4px ${bulb.color})`,
              }}
            />
          ))}
        </svg>
        <div className="flex gap-2.5 overflow-x-auto pb-1 md:grid md:grid-cols-[repeat(15,minmax(0,1fr))] md:overflow-visible">
          {books.map((book, index) => {
            const dimmed = !matchesMood(book.slug, mood);
            const saved = !!book.slug && savedSlugs.has(book.slug);
            return (
              <button
                key={book.id}
                type="button"
                data-book-slug={book.slug ?? undefined}
                aria-label={book.title}
                onClick={() => onSelectBook(book)}
                className={`group relative w-20 shrink-0 cursor-pointer outline-none transition-all duration-300 hover:-translate-y-3 focus-visible:-translate-y-3 sm:w-24 md:w-auto ${
                  dimmed ? "opacity-20 grayscale" : ""
                }`}
              >
                <span className="mb-1 block text-center text-xs tracking-widest text-white/35 transition-colors group-hover:text-[#f59e0b]">
                  {pad(index + 1)}
                </span>
                <span className="relative block aspect-[2/3] overflow-hidden rounded-[3px] shadow-[0_14px_22px_-10px_rgba(0,0,0,0.8)]">
                  {book.coverImageUrl && (
                    <img
                      src={proxyImageUrl(book.coverImageUrl, 200)}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  )}
                  {saved && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-[#f59e0b] text-[11px] font-bold text-[#1b1404] shadow"
                    >
                      ✓
                    </span>
                  )}
                </span>
                {/* Тултип при наведении */}
                <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-3 hidden w-44 -translate-x-1/2 rounded-lg border border-white/10 bg-[#0b0f1b] p-2.5 text-left opacity-0 shadow-2xl transition-opacity group-hover:opacity-100 md:block">
                  <span className="block text-sm font-bold text-white">{book.title}</span>
                  <span className="mt-0.5 block text-xs text-white/60">{book.author}</span>
                  {book.rating != null && book.rating > 0 && (
                    <span className="mt-1 block text-xs font-semibold text-[#f59e0b]">
                      ★ {formatRating(book.rating)}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {/* Доска полки и тёплая тень снизу */}
        <div
          aria-hidden="true"
          className="h-3.5 rounded-sm shadow-[0_20px_44px_-10px_rgba(245,158,11,0.25)]"
          style={{ background: "linear-gradient(#3a2a1c, #24190f)" }}
        />
      </div>

      {/* Букстраж в контексте подборки */}
      <div className="mt-5 flex flex-wrap items-center gap-2 text-sm text-white/60">
        <span>✦ Не знаешь, с чего начать? Спроси Букстража:</span>
        {STRAZH_CHIPS.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onAskStrazh(chip)}
            className="cursor-pointer rounded-full border border-dashed border-white/25 bg-white/[0.04] px-3 py-1 text-[13px] text-white transition-colors outline-none hover:border-[#f59e0b] hover:text-[#f59e0b] focus-visible:ring-2 focus-visible:ring-[#f59e0b]"
          >
            {chip.label}
          </button>
        ))}
      </div>
    </section>
  );
}
