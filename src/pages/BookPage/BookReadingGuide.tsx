// src/pages/BookPage/BookReadingGuide.tsx
// «Гид по чтению» — AI-паспорт книги (Book.readingGuide): Bento-сетка
// по референсу reference/stitch_book_page_ui_redesign.
// Рендерится ТОЛЬКО при заполненном паспорте; без него страница не меняется.
// ВАЖНО для SEO: текст блока попадает в пререндер-HTML.
import { Clock, Compass, CheckCircle2, XCircle, Brain, BookOpen, Rabbit, Squirrel, Turtle } from "lucide-react";
import { getReadingGuideAudience, getReadingGuideTakeaways, type ReadingGuide } from "@/lib/bookApi";
import { AudienceText } from "./AudienceText";

export type ReadingPace = "быстрый" | "размеренный" | "медленный" | string;
export type Difficulty = "легко" | "средне" | "сложно" | string;

export interface BookReadingGuideProps {
  guide: ReadingGuide;
  className?: string;
}

const CARD =
  "rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 backdrop-blur-xl";

// ─── Шкалы темпа и сложности ────────────────────────────────────────────────

const PACE_CONFIG: Record<string, { label: string; active: number; color: string; icon: typeof Rabbit; iconTitle: string }> = {
  "быстрый": { label: "Быстрый", active: 3, color: "text-emerald-400", icon: Rabbit, iconTitle: "Заяц" },
  "размеренный": { label: "Размеренный", active: 2, color: "text-amber-400", icon: Squirrel, iconTitle: "Белка" },
  "медленный": { label: "Медленный", active: 1, color: "text-indigo-400", icon: Turtle, iconTitle: "Черепаха" },
};

// Сложность — контурные раскрытые книги: одна зелёная — легко, две оранжевые —
// средне, три красные — сложно (§4, «Особенности чтения»).
const DIFFICULTY_CONFIG: Record<string, { label: string; active: number; color: string }> = {
  "легко": { label: "Легко", active: 1, color: "text-emerald-400" },
  "средне": { label: "Средне", active: 2, color: "text-amber-400" },
  "сложно": { label: "Сложно", active: 3, color: "text-rose-400" },
};

function resolveScaleKey<T extends Record<string, unknown>>(
  config: T,
  value: string,
  aliases: Record<string, string>,
): keyof T | undefined {
  const normalized = value.trim().toLowerCase();
  if (normalized in config) return normalized as keyof T;
  const alias = aliases[normalized];
  if (alias && alias in config) return alias as keyof T;
  return undefined;
}

const PACE_ALIASES: Record<string, string> = {
  "динамичный": "быстрый",
  "медитативный": "медленный",
  "быстрая": "быстрый",
  "средняя": "размеренный",
  "умеренный": "размеренный",
  "спокойный": "размеренный",
  "медленная": "медленный",
  "тягучий": "медленный",
};

const DIFFICULTY_ALIASES: Record<string, string> = {
  "легкое чтение": "легко",
  "высокий порог входа": "сложно",
  "средняя сложность": "средне",
  "лёгкая сложность": "легко",
  "легкая сложность": "легко",
  "высокая сложность": "сложно",
  "тяжело": "сложно",
  "средний": "средне",
  "легкий": "легко",
  "лёгкий": "легко",
};

const PACE_ANIMALS: { icon: typeof Rabbit; title: string }[] = [
  { icon: Turtle, title: "Черепаха" },
  { icon: Squirrel, title: "Белка" },
  { icon: Rabbit, title: "Заяц" },
];

function PaceScale({ value }: { value: string }) {
  const key = resolveScaleKey(PACE_CONFIG, value, PACE_ALIASES);
  const config = key ? PACE_CONFIG[key] : undefined;
  if (!config) {
    return (
      <span className="rounded-full border border-(--bp-outline-variant) bg-(--bp-surface-container-low) px-3 py-1 bp-font-body text-[12px] text-(--bp-on-surface-variant)">
        {value}
      </span>
    );
  }
  return (
    <div className="group/scale relative flex items-center gap-3">
      <div className="flex items-center gap-1.5" role="img" aria-label={`Темп: ${config.label}`}>
        {PACE_ANIMALS.map(({ icon: Icon, title }, idx) => {
          const isActive = idx + 1 === config.active;
          return (
            <span key={title} title={title} className="inline-flex">
              <Icon
                className={`h-4 w-4 transition-all duration-200 ${
                  isActive ? `${config.color} scale-125 drop-shadow-[0_0_6px_currentColor]` : "text-white/25"
                }`}
                aria-hidden="true"
              />
            </span>
          );
        })}
      </div>
      <span className={`bp-font-label text-[12px] font-bold ${config.color}`}>{config.label}</span>
      <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[12px] border border-(--bp-outline-variant) bg-(--bp-surface-container-high) px-3 py-1.5 bp-font-body text-[12px] text-(--bp-on-surface) opacity-0 shadow-xl transition-opacity duration-200 group-hover/scale:opacity-100">
        {key === "быстрый" && "Быстрый темп, короткие главы"}
        {key === "размеренный" && "Спокойное чтение, развёрнутые описания"}
        {key === "медленный" && "Тягучий стиль, много философии"}
      </div>
    </div>
  );
}

function DifficultyScale({ value }: { value: string }) {
  const key = resolveScaleKey(DIFFICULTY_CONFIG, value, DIFFICULTY_ALIASES);
  const config = key ? DIFFICULTY_CONFIG[key] : undefined;
  if (!config) {
    return (
      <span className="rounded-full border border-(--bp-outline-variant) bg-(--bp-surface-container-low) px-3 py-1 bp-font-body text-[12px] text-(--bp-on-surface-variant)">
        {value}
      </span>
    );
  }
  return (
    <div className="group/scale relative flex items-center gap-3">
      <div className="flex items-center gap-1.5" role="img" aria-label={`Сложность: ${config.label}`}>
        {[1, 2, 3].map((i) => (
          <BookOpen
            key={i}
            aria-hidden="true"
            className={`h-4 w-4 transition-colors duration-200 ${
              i <= config.active ? config.color : "text-(--bp-outline-variant)"
            }`}
          />
        ))}
      </div>
      <span className={`bp-font-label text-[12px] font-bold ${config.color}`}>{config.label}</span>
      <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[12px] border border-(--bp-outline-variant) bg-(--bp-surface-container-high) px-3 py-1.5 bp-font-body text-[12px] text-(--bp-on-surface) opacity-0 shadow-xl transition-opacity duration-200 group-hover/scale:opacity-100">
        {key === "легко" && "Доступно каждому, без сложного лексикона"}
        {key === "средне" && "Нужно внимание к деталям и контексту"}
        {key === "сложно" && "Академичный стиль, плотный текст"}
      </div>
    </div>
  );
}

// ─── Карточки Bento Grid ────────────────────────────────────────────────────

function VibeCard({ guide }: { guide: ReadingGuide }) {
  const vibes = guide.vibe
    ? guide.vibe.split(",").map((v) => v.trim()).filter(Boolean)
    : [];

  return (
    <div className={`md:col-span-12 lg:col-span-5 ${CARD} flex flex-col gap-4 p-4 md:p-6`}>
      <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-primary)">
        Вайб и атмосфера
      </span>
      {vibes.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {vibes.map((v, idx) => (
            <span
              key={v}
              className={`rounded-[12px] border border-dashed px-3 py-1.5 bp-font-body text-[14px] leading-[20px] ${
                idx === 0
                  ? "border-(--bp-primary)/70 bg-(--bp-primary-container)/50 text-(--bp-on-primary-container)"
                  : "border-(--bp-outline-variant) bg-(--bp-surface-container-high)/70 text-(--bp-on-surface)"
              }`}
            >
              {v}
            </span>
          ))}
        </div>
      )}
      <div className="border-t border-(--bp-outline-variant)/60 pt-3">
        <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
          О книге в одной фразе
        </span>
        <p className="mt-1 bp-font-body text-[16px] leading-[24px] text-(--bp-on-surface)">
          {guide.short_hook}
        </p>
      </div>
    </div>
  );
}

function MetricsCard({ guide }: { guide: ReadingGuide }) {
  return (
    <div className={`md:col-span-6 lg:col-span-3 ${CARD} flex h-full flex-col gap-4 p-4 md:p-6`}>
      <span className="flex items-center gap-2 bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
        <Compass className="h-3.5 w-3.5" />
        Параметры чтения
      </span>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 bp-font-label text-[12px] font-bold text-(--bp-on-surface-variant)">
              <Clock className="h-3.5 w-3.5" />
              Темп
            </span>
          </div>
          <PaceScale value={guide.reading_pace} />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 bp-font-label text-[12px] font-bold text-(--bp-on-surface-variant)">
              <Brain className="h-3.5 w-3.5" />
              Сложность
            </span>
          </div>
          <DifficultyScale value={guide.difficulty} />
        </div>
      </div>
    </div>
  );
}

function TakeawaysCard({ takeaways }: { takeaways: string[] }) {
  if (takeaways.length === 0) return null;

  return (
    <div className={`md:col-span-6 lg:col-span-4 ${CARD} flex flex-col gap-3 p-4 md:p-6`}>
      <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-primary)">
        Ключевые акценты
      </span>
      <ol className="flex flex-col gap-2.5 bp-font-body text-[14px] leading-[20px] text-(--bp-on-surface-variant)">
        {takeaways.map((point, idx) => (
          <li key={idx} className="flex gap-2">
            <span className="bp-font-mono font-semibold text-(--bp-primary)">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span>{point}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function AudienceCard({ guide }: { guide: ReadingGuide }) {
  const { likes, friction, hasBoth } = getReadingGuideAudience(guide);
  if (!likes && !friction) return null;
  const textClass = "bp-font-body text-[15px] leading-[22px] text-(--bp-on-surface-variant)";

  return (
    <div
      className={`grid items-start gap-4 md:gap-5 ${
        hasBoth ? "grid-cols-1 md:grid-cols-[1fr_auto_1fr]" : "grid-cols-1"
      }`}
    >
      {likes && (
        <div className={`${CARD} flex flex-col gap-2 p-4 md:p-5`}>
          <h3 className="flex items-center gap-2 bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            Кому понравится
          </h3>
          <AudienceText kind="likes" value={likes} className={textClass} />
        </div>
      )}

      {/* Маскот «раздвигает» блоки — только desktop, на мобиле скрыт.
          Декоративный background-image (без <img>), чтобы Google не выбирал
          квадратного маскота миниатюрой выдачи вместо обложки книги. */}
      {hasBoth && (
        <div
          data-mascot="reading-guide"
          aria-hidden="true"
          style={{ backgroundImage: 'url("/bookstrazh-books.webp")' }}
          className="hidden md:block self-center justify-self-center size-40 bg-contain bg-center bg-no-repeat select-none pointer-events-none"
        />
      )}

      {friction && (
        <div className={`${CARD} flex flex-col gap-2 p-4 md:p-5`}>
          <h3 className="flex items-center gap-2 bp-font-title text-[16px] font-bold leading-6 text-(--bp-on-surface)">
            <XCircle className="h-5 w-5 text-rose-400" />
            Кому пропустить
          </h3>
          <AudienceText kind="friction" value={friction} className={textClass} />
        </div>
      )}
    </div>
  );
}

function HowToCard({ guide }: { guide: ReadingGuide }) {
  const before = (guide.before ?? []).filter(Boolean);
  if (!guide.howToRead?.trim() && !before.length) return null;
  return (
    <div className={`${CARD} flex flex-col gap-3 p-4 md:p-6`}>
      <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-primary)">
        Как читать
      </span>
      {guide.howToRead?.trim() && (
        <p className="bp-font-body text-[15px] leading-[22px] text-(--bp-on-surface)">{guide.howToRead}</p>
      )}
      {!!before.length && (
        <>
          <span className="bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] text-(--bp-on-surface-variant)">
            Что знать до чтения
          </span>
          <ul className="list-disc pl-5 bp-font-body text-[14px] leading-[20px] text-(--bp-on-surface-variant)">
            {before.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ─── Основной компонент ─────────────────────────────────────────────────────

export function BookReadingGuide({ guide, className }: BookReadingGuideProps) {
  const takeaways = getReadingGuideTakeaways(guide);

  return (
    <section
      id="guide"
      aria-label="Стоит ли читать?"
      className={`flex flex-col gap-4 md:gap-5 ${className ?? ""}`}
    >
      <h2 className="sr-only">Стоит ли читать?</h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-5">
        <VibeCard guide={guide} />
        <TakeawaysCard takeaways={takeaways} />
        {(guide.reading_pace.trim() || guide.difficulty.trim()) && <MetricsCard guide={guide} />}
      </div>
      <HowToCard guide={guide} />
      <AudienceCard guide={guide} />
    </section>
  );
}
